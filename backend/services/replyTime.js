// 回信里的“我”和“你”各有一个今天。所有生成路径共用这一条时间线。
function timePerspective({ sent, replied }, cues) {
  const reader = '回信里的时间和人称：回信人（我）在' + replied + '落笔，寄回' + sent + '给刚放下笔的你。只有我走过了十年。'
  const distance = cues.brief || cues.missingRecipient
    ? '落款会标明日期，时间差可以藏在字里。'
    : '动笔前想一想，隔着这些年，有什么话比当场更想对那时的对方说？让这一点不同自然留在信里。对方的今天还没结束。落款已有日期，不用解释投递或收信过程。'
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

// 年份本身可以自然出现。仅对交代投递流程和机械复述时差的句子提出修改。
function explainsDelivery(text) {
  const delay = /(?:十|10)年(?:后|以后|之后|过去|了)?[，, ]*(?:我|我也|我这边)?(?:才|刚|终于|刚刚|这才|到今天才)(?:刚|终于|能|刚刚|亲手)?(?:读到|收到|读完|(?:看到|看见|拆开|拿到|打开).{0,8}信)/
  const transit = /(?:这封信|原信|你的信|你写的信)[^。！？\n]{0,14}(?:走了|花了|用了|要等|需要|在路上|隔了|迟了|晚了|等了|经过了)[^。！？\n]{0,6}(?:十|10)年/
  return delay.test(text) || transit.test(text)
}

// 隐含的时间感无法穷举。缺少时间线索只建议润色，不把某个词设成投递门槛。
function timeSuggestion(text, { cues, content }) {
  if (cues.brief) return
  const decades = value => value.match(/(?<![几数二三四五六七八九0-9])(?:十|10)年/g)?.length || 0
  if (explainsDelivery(text) && !/(?:多久|多长时间|什么时候|哪年|几时).{0,8}(?:收到|读到|送到)|信.{0,6}(?:走了|寄了|要走)多久/.test(content)) {
    return '删掉介绍收信时间和投递过程的句子。把篇幅留给最想寄回去的那点心意，不再补时间说明。'
  }
  if ((text.match(/来得及/g) || []).length > 1) {
    return '“来得及”出现了多次。去掉重复的催促，让对方自己决定接下来怎么做。'
  }
  if (decades(text) > Math.max(1, decades(content))) {
    return '反复提到年数把心里话挤掉了。删掉时间说明，至多留一处年数。让读信人听见你现在才愿意寄回去的那句话。'
  }
  if (cues.missingRecipient) return
  if (/刚刚|刚才|今天|今晚|刚学|终于/.test(content) &&
      /你(?:现在|如今)还([^，。！？\n]{1,3})不\1[\p{L}]/u.test(text)) {
    return '对方刚写完信，你却像在多年后打听近况。回到对方今天刚经历的动作，把你隔了十年的心愿送到那一刻。'
  }
  // 写信人还有机会赶上眼前这一刻。让时间差藏在动作里，不强迫补写年份。
  const inTime = /(?:回信|这封信|这几句话|这张纸|这句话)[^。！？\n]{0,32}(?:赶上|赶得上|赶得及|在你.{1,12}(?:之前|以前|前送到|前到))/.test(text)
  if (inTime || decades(text) || /这些年|这么多年|多年后|当年的|来得及|赶在|回到|寄回|才懂|如今|那时的|再也回不去|过了这么久|到现在才|隔了这么久|到今天才|早些年|一晃这么久/.test(text)) return
  if (/(?:哪天|下次|下回|改天|有空|等你回来|等咱们见面)[^。！？\n]{0,20}(?:给我(?!也?留)|找我|我陪|我想|我也想|见面|一起|叫上我|咱俩|我们)/.test(text)) {
    return '这像在约下一次见面。把回信送回对方还在经历这件事的今天，写出你从十年后回望这个细节才有的感受。'
  }
  if (text.length > 50 && !cues.scene) {
    return '让十年之隔改变你想说的话。对你已经回不去的那一刻，对方还身在其中。用一处具体细节写出这份距离，不解释送信的过程。'
  }
}

module.exports = { timePerspective, reversesTime, timeSuggestion }
