// 回信里的“我”和“你”各有一个今天。所有生成路径共用这一条时间线。
function timePerspective({ sent, replied }, cues) {
  const reader = '回信里的时间和人称：回信人（我）在' + replied + '落笔，寄回' + sent + '给刚放下笔的你。只有我走过了十年。'
  const distance = cues.brief || cues.missingRecipient
    ? '落款会标明日期，时间差可以藏在字里。'
    : '让人读出一句只有从未来写回去才能说的话。回信人现在才读到，读信人此刻还来得及。把这段距离落在来信的一处细节里，轻轻点一次十年就够。不要解释投递过程。'
  return [reader, distance].join('\n')
}

// 只拦截明确把读信人放在未来的说法。允许写信人提起更早的十年，也允许设想未来。
function reversesTime(text, { content, dates }) {
  const from = dates.replied.slice(0, 4)
  const to = dates.sent.slice(0, 4)
  const reversedYears = new RegExp('(?:你那边|你那里|你那儿|你现在)(?:现在|已|已经)?是' + from + '年|我从' + to + '年.{0,8}寄给' + from + '年的你')
  if (reversedYears.test(text)) return true
  // “这几十年”不能用来描述本次投递。原信明确提到的往年经历不受影响。
  if (!/几十年|数十年/.test(content) && /(?:隔了|隔着|过去了|走过了|这一等就是|一晃就是|这)(?:好)?(?:几十|数十)年/.test(text)) return true
  if (/^(?:亲爱的|写给|致)?十年后的(?:你|我|自己)(?:[：:！!\n]|[，,]\s*你好)/.test(text)) return true
  if (/你(?:看到|收到|读到|拆开)这封(?:回)?信(?:的?时候|时)?[，, ]*(?:就|应该|都|也|已经|早已|又|是|过去了?|过了|相隔|隔了){1,5}(?:整整)?(?:十|10)年(?:后|以后|了)/.test(text)) return true
  if (/(?:十|10)年(?:前|没|来|里)|(?:已经|认识|相识|过了|隔了)(?:十|10)年/.test(content)) return false
  if (/这(?:十|10)年(?:来|里)?[，, ]*你(?:都)?过得(?:怎么样|好[吗么]|还好)/.test(text)) return true
  return /(?:十年过去了|过去了十年|隔了十年|一晃十年)[，,。 ]*你(?:现在|如今|大概|恐怕|也许|兴许|可能|应该|早)?[^，。！？\n]{0,10}(?:忘了|忘记|还记得吗|还[^，。！？\n]{1,6}吗)/.test(text)
}

// 隐含的时间感无法穷举。缺少时间线索只建议润色，不把某个词设成投递门槛。
function timeSuggestion(text, { cues, content }) {
  if (cues.brief) return
  const decades = value => value.match(/(?<![几数二三四五六七八九0-9])(?:十|10)年/g)?.length || 0
  if (decades(text) > Math.max(1, decades(content)) || /(?:这封信|原信|你的信).{0,15}(?:要等|需要|花了|用了).{0,5}十年才/.test(text)) {
    return '反复提到年数把心里话挤掉了。删掉时间说明，至多留一处年数。让读信人听见你现在才愿意寄回去的那句话。'
  }
  if (cues.missingRecipient) return
  if (/刚刚|刚才|今天|今晚|刚学|终于/.test(content) &&
      /你(?:现在|如今)还([^，。！？\n]{1,3})不\1[\p{L}]/u.test(text)) {
    return '对方刚写完信，你却像在多年后打听近况。回到对方今天刚经历的动作，把你隔了十年的心愿送到那一刻。'
  }
  if (decades(text) || /这些年|这么多年|多年后|当年的|来得及|赶在|回到|寄回|才懂|如今|那时的|再也回不去|过了这么久|到现在才|隔了这么久|到今天才|早些年|一晃这么久/.test(text)) return
  if (/(?:哪天|下次|下回|改天|有空|等你回来|等咱们见面)[^。！？\n]{0,20}(?:给我|找我|我陪|我想|我也想|见面|一起|叫上我|咱俩|我们)/.test(text)) {
    return '这像在约下一次见面。把回信送回对方还在经历这件事的今天，写出你从十年后回望这个细节才有的感受。'
  }
  if (text.length > 50 && !cues.scene) {
    return '让十年之隔改变你想说的话。把你已经回不去的那一刻和对方还没过完的今天写到一起。正文里轻轻点到一次十年就好。'
  }
}

module.exports = { timePerspective, reversesTime, timeSuggestion }
