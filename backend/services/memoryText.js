const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
const filler = new Set((
  '我 你 您 他 她 它 们 一个 这 那 哪 大家 自己 这里 那里 这个 那个 我们 你们 他们 她们 咱们 这边 那边 这次 哪天 那次 ' +
  '的 地 得 了 吗 啊 呢 呀 和 就 而 在 是 还 想 写 说 又 也 都 让 再 来 不 有 没 把 给 被 跟 在 对 从 去 为 要 会 好 ' +
  '现在 今天 昨天 明天 昨晚 有时 时间 以后 以前 将来 未来 那天 那年 第一次 最近 一直 时候 有时候 那时候 终于 ' +
  '想你 我想 想念 想起 记得 还有 依然 还是 可以 可能 会不会 不会 知道 不知 一起 再见 亲爱 亲爱的 妈妈 爸爸 父母 自己 朋友 ' +
  '你好 开心 难过 真的 感觉 觉得 就是 只是 已经 什么 为什么 怎么 怎么样 这样 那样 一点 一下 一件 小事 因为 所以 ' +
  '我去 你去 一定 当然 这件事 一件事 碰到 只有 看到 看见 听到 没有 能不能 这句话 那句话 上次 这回 多少 好的 好了 ' +
  '事情 好像 是不是 有没有 试着 到了 去了 也是 可是 其实 如果 然后 好久 不见 有点 好累 高兴 说话 这封 写信 回信 告诉'
).split(/\s+/))

// 用来信中的实词和相邻词组匹配，避免把常见问候或时间词当成一段共同经历。
function keyPhrases(content, limit = 24) {
  const counts = new Map()
  let run = []
  for (const { segment, isWordLike } of segmenter.segment(content.toLowerCase())) {
    if (!isWordLike || filler.has(segment) || /^(?:[我你他她它][又也还想是有会在]|[一二三四五六七八九十几\d]+(?:年|天|次|月|个|岁)?)$/.test(segment)) {
      run = []
      continue
    }
    run = [...run.slice(-2), segment]
    for (let i = 0; i < run.length; i++) {
      const term = run.slice(i).join('')
      if (term.length < 2 || term.length > 24 || !/\p{L}/u.test(term)) continue
      const item = counts.get(term) || { occurrences: 0, whole: i === run.length - 1 }
      item.occurrences++
      counts.set(term, item)
    }
  }
  const weight = ([term, item]) => (item.whole ? 3 : 0) + Math.min(5, term.length) + Math.min(3, item.occurrences)
  return [...counts].sort((a, b) => weight(b) - weight(a)).slice(0, limit).map(([term]) => term)
}

function matchedPhrases(body, terms) {
  const text = body.toLowerCase()
  const found = []
  for (const term of terms) {
    const index = text.indexOf(term)
    if (index >= 0) found.push({ index, term })
  }
  // 合并「橘子」「汽水」「橘子汽水」这样的重叠线索，优先整词相接的段落。
  found.sort((a, b) => b.term.length - a.term.length)
  const distinct = []
  for (const item of found) {
    if (!distinct.some(other => other.term.includes(item.term))) distinct.push(item)
  }
  return distinct
}

function bestMatch(body, terms) {
  const distinct = matchedPhrases(body, terms)
  if (!distinct.length) return null
  const { index, term } = distinct[0]
  const score = Math.min(7, term.length) + 2 * Math.min(3, distinct.length - 1)
  return { index, term, score }
}

// 仅同一收信人的旧信、写给自己时的日记可参与生成。没有可信来源时默认隔离。
function allowsMemory(origin, name) {
  return origin === 'same' || (origin === 'journal' && name === '自己')
}

// 本地复核是第二道防线。来源不匹配的摘录在构造模型消息前就已隔离。
function borrowsStory(text, memory, known) {
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s\p{Cf}]/gu, '')
  const given = normalize(known)
  const source = normalize(memory)
  const draft = normalize(text)
  const greeting = source.match(/^(?:亲爱的|敬爱的)?([\p{L}]{2,8})[,，:：!！]/u)?.[1]
  if (greeting && !filler.has(greeting) && !given.includes(greeting) && draft.includes(greeting)) return true
  // 已写进本轮信件的物件不因前后多一个动词或量词而被当成泄漏。
  const terms = keyPhrases(source, 400).filter(term => !given.includes(term) &&
    !(term.length >= 3 && (given.includes(term.slice(1)) || given.includes(term.slice(0, -1)))))
  const matches = matchedPhrases(draft, terms)
  if (!matches.length) return false
  if (matches.length >= 2 || matches.some(({ term }) => term.length >= 3)) return true
  // 对方只在日记或另一封信里写到的细节，不能说成已经亲口告诉过你。
  if (matches.some(({ index }) =>
    /你(?:说|提|提到|说过|提过)的(?:那|这)?(?:个|件|一件|一个|张|把|只)?$/.test(draft.slice(Math.max(0, index - 12), index)))) return true
  const claim = /我(?:这边|当时|那天|也|还|就|早就|已经|一直){0,3}(?:记着|记得|没忘|收好|带上了|带着呢|准备好了|答应过|买好了)/
  return claim.test(text)
}

module.exports = { keyPhrases, bestMatch, borrowsStory, allowsMemory }
