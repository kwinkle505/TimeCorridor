const labels = {
  short: '多用短句，干脆地说完',
  flowing: '顺着一个念头往下说，句子可以长些',
  lines: '喜欢换行，一段只说一个意思',
  pause: '有些话用省略号停一停',
  aside: '偶尔用括号补一句心里话',
  laugh: '遇到好笑的事会写“哈哈”',
  soft: '句尾偶尔带“呀”或“啦”',
  frank: '说心里话时偶尔用“说实话”',
  turn: '想到另一件事时偶尔用“对了”',
  lively: '高兴时喜欢用感叹号'
}

function selectedStyle(keys) {
  if (!Array.isArray(keys)) return []
  return [...new Set(keys)].filter(k => typeof k === 'string' && Object.hasOwn(labels, k))
    .slice(0, 3).map(k => labels[k])
}

async function writingStyle(all, userId) {
  const rows = await all(
    "SELECT content FROM letters WHERE user_id = ? AND recipient IN ('十年后的自己','自己') AND deliver_on IS NULL AND trim(content) <> '' ORDER BY created_at DESC, id DESC LIMIT 20",
    [userId]
  )
  const texts = rows.map(row => row.content.trim()).filter(Boolean)
  const count = texts.length
  const traits = []
  const sentences = texts.flatMap(text => text.split(/[。！？!?\n…]+/u))
    .map(s => s.replace(/\s/g, '').length).filter(Boolean).sort((a, b) => a - b)
  if (sentences.length >= 3) {
    const median = sentences[Math.floor(sentences.length / 2)]
    if (median <= 12) traits.push('short')
    if (median >= 26) traits.push('flowing')
  }
  const patterns = {
    lines: /\S[^\n]*\n+\s*\S/, pause: /…|\.{3}/, aside: /[（(].+?[）)]/,
    laugh: /哈哈/, soft: /[呀啦](?:[。！!？?，,\s]|$)/, frank: /说实话/,
    turn: /(?:^|[\s，。！？])对了[，,！!]/, lively: /[！!]/
  }
  // 每封最多投一票，避免一封很长的信把偶然用法变成习惯。
  const recurring = Object.entries(patterns)
    .map(([key, pattern]) => ({ key, hits: texts.filter(text => pattern.test(text)).length }))
    .filter(({ hits }) => hits >= Math.max(2, Math.ceil(count * 0.3)))
    .sort((a, b) => b.hits - a.hits)
  traits.push(...recurring.map(item => item.key))
  return { count, options: (traits.length ? traits : Object.keys(labels)).map(key => ({ key, label: labels[key] })), estimated: traits.length > 0 }
}

module.exports = { writingStyle, selectedStyle }
