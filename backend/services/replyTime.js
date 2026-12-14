// 回信里的“我”和“你”各有一个今天。所有生成路径共用这一条时间线。
function timePerspective({ sent, replied }, cues) {
  const voice = '请写一封穿越时间的私人回信。时间坐标仅供定位，正文不报日期。'
  const reader = '回信人（我）在' + replied + '落笔 → 回信寄回' + sent + '给刚写完原信的人（你）。只有我走过了十年。对读回信的人来说，刚才的事依然是刚才，明天的事还没发生。原信里的往事仍是往事。'
  const distance = cues.brief
    ? '尊重对方要求的简短程度，时间差可以藏在字里。'
    : '让读信的人从正文就知道这封信穿过了十年。把十年的距离写进一个具体的念头里，让它和对方今天的某一刻碰上。别交代中间十年的结果。'
  return [voice, reader, distance].join('\n')
}

// 只拦截明确把读信人放在未来的说法。允许写信人提起更早的十年，也允许设想未来。
function reversesTime(text, { content, dates }) {
  const from = dates.replied.slice(0, 4)
  const to = dates.sent.slice(0, 4)
  const reversedYears = new RegExp('(?:你那边|你那里|你那儿|你现在)(?:现在|已|已经)?是' + from + '年|我从' + to + '年.{0,8}寄给' + from + '年的你')
  if (reversedYears.test(text)) return true
  if (/^(?:亲爱的|写给|致)?十年后的(?:你|我|自己)(?:[：:！!\n]|[，,]\s*你好)/.test(text)) return true
  if (/你(?:看到|收到|读到|拆开)这封(?:回)?信(?:的?时候|时)?[，, ]*(?:就|应该|都|也|已经|早已|又|是|过去了?|过了|相隔|隔了){1,5}(?:整整)?(?:十|10)年(?:后|以后|了)/.test(text)) return true
  if (/(?:十|10)年(?:前|没|来|里)|(?:已经|认识|相识|过了|隔了)(?:十|10)年/.test(content)) return false
  if (/这(?:十|10)年(?:来|里)?[，, ]*你(?:都)?过得(?:怎么样|好[吗么]|还好)/.test(text)) return true
  return /(?:十年过去了|过去了十年|隔了十年|一晃十年)[，,。 ]*你(?:现在|如今|大概|恐怕|也许|兴许|可能|应该|早)?[^，。！？\n]{0,10}(?:忘了|忘记|还记得吗|还[^，。！？\n]{1,6}吗)/.test(text)
}

// 隐含的时间感无法穷举。缺少时间线索只建议润色，不把某个词设成投递门槛。
function timeSuggestion(text, { cues, content }) {
  if (cues.brief || cues.missingRecipient) return
  if (/刚刚|刚才|今天|今晚|刚学|终于/.test(content) &&
      /你(?:现在|如今)还([^，。！？\n]{1,3})不\1[\p{L}]/u.test(text)) {
    return '对方刚写完信，你却像在多年后打听近况。回到对方今天刚经历的动作，把你隔了十年的心愿送到那一刻。'
  }
  if (/(?:十年|10年|这些年|这么多年|多年后|当年的|来得及|赶在|回到|寄回|才懂|如今|那时的|再也回不去)/.test(text)) return
  if (/(?:哪天|下次|下回|改天|有空|等你回来|等咱们见面)[^。！？\n]{0,20}(?:给我|找我|我陪|我想|我也想|见面|一起|叫上我|咱俩|我们)/.test(text)) {
    return '这像在约下一次见面。把回信送回对方还在经历这件事的今天，写出你从十年后回望这个细节才有的感受。'
  }
  if (text.length > 50 && !cues.scene) {
    return '遮住日期，这段话像当天的聊天。请直接写出十年之隔，把它落到信里的一件小事上。那一刻你已经回不去，对方却还在里面。'
  }
}

module.exports = { timePerspective, reversesTime, timeSuggestion }
