// 先分清是“我告诉你”还是“你讲给我听”，再判断想听的是今天还是一段近况。
const decline = /(?:别|不用|不必)(?:再|跟我|给我)?(?:讲|说|写|告诉|分享|聊)|不想听/
const reporting = /(?:告诉|跟|和|对|给)[你您](?:说|讲|分享)|[你您]问我|讲给[你您]听|[你您]说[你您]|(?:听说|[他她]说)[你您]/
const invitation = /(?:^|请|能不能|可以|给我|跟我|想请|轮到你)(?:你|您)?(?:也|再)?(?:讲|说|聊|写|分享|告诉我|想象|描述)|想听|听[你您](?:讲|说)|我问[你您]/
const todayQuestion = /^(?:[你您]今天|今天[你您]?|今天的[你您])(?:过得|过的|都|又|还|有|遇到|碰到|发生了|最){0,3}(?:怎样|怎么样|好吗|好不好|做了些?什么|干了些?什么|什么事|什么.{0,6}(?:事|开心|高兴)|开心吗)/
const lifeQuestion = /^[你您]?(?:最近|近来|这几天|现在)(?:过得|过的|都|又|还|在){0,3}(?:怎么样|怎样|好吗|好不好|忙什么|有什么新鲜事)/

function sceneRequest(content) {
  const clauses = content.replace(/[“「"][^”」"\n]*[”」"]/g, '').split(/[。！？!?；;，,\n]/)
  let recent = false
  for (const clause of clauses) {
    const line = clause.replace(/\s/g, '')
    if (decline.test(line) || reporting.test(line)) continue
    const question = line.replace(/^(?:那|不知道|我?想知道)/, '')
    if (todayQuestion.test(question)) return 'today'
    if (lifeQuestion.test(question)) recent = true
    const request = invitation.exec(line)
    if (!request) continue
    const topic = line.slice(request.index + request[0].length)
    if (/^.{0,12}(?:[你您]的今天|今天.{0,12}(?:小事|趣事|开心的事|高兴的事|一天|怎么过|过得|发生|做了些?什么))/.test(topic)) return 'today'
    if (/^.{0,12}(?:近况|(?:最近|这几天|近来).{0,8}(?:小事|趣事|生活|忙什么)|(?:十年后|未来|平常|普通).{0,8}(?:一天|日常|生活))/.test(topic)) recent = true
  }
  return recent ? 'life' : null
}

// 只拦把具体经历写成既成事实的句子。愿望、假设和当下的情绪可以自由表达。
const past = /(?:[零一二三四五六七八九十几两百\d]{1,4}年|多年)前|上次|上回|当年|那年|从前|以前/
const recent = /前几天|前两天|前些天|前天|昨天|昨晚|上周|上个月|最近|近来|这几天|这阵子|刚才|刚刚|今天|今早|今晚|早上|晚上/
const activity = /路过|经过|去过|去了|见过|遇到|碰见|看见|买了|坐了|坐过|搬了|换了|修好|学会|翻出|找出|做饭|做晚饭|切菜|洗碗|下班|买菜|吃饭|吃早饭|上班|散步|坐车|骑车|开车|练琴|跑步|等过|等了|买过|喝过|吃过|住过|去(?!世|年|向)/
const conditional = /要是|假如|假若|如果|要能|真想|希望|多想|好想|我想(?!起)|我也想(?!起)|我会|我愿|我可以|我打算|我准备|我想象|仿佛|好像|就像|好比|譬如|等我|下次|改天|哪天|以后/
const shared = /我们|咱们|咱俩|我[和跟与]你|你[和跟与]我/

// 只有来信邀请讲近况时，才允许想象一个属于回信人自己的当下场景。
// “十年前我也等过”“上回我们一起去”是过往事实，不因邀请而获得依据。
function canImagine(cues, when, part) {
  if (!cues.scene || past.test(when) || shared.test(part)) return false
  return cues.scene === 'life' || (cues.imaginedDay && /今天|今早|今晚|刚才|刚刚|早上|晚上/.test(when))
}

function supported(event, when, together, letter) {
  const { content, note, memory, memoryOrigin, identity } = letter
  const self = identity.name === '自己'
  // 写给别人的旧信或自己的日记不能证明收信人做过某件事。
  const evidence = [content, note]
  if (memoryOrigin === 'same' || (self && memoryOrigin === 'journal')) evidence.push(memory)
  return evidence.filter(Boolean).some(source => source.split(/[。！？!?；;\n]/).some(sentence => {
    const position = sentence.indexOf(event, sentence.indexOf(when))
    if (!sentence.includes(when) || position === -1) return false
    const before = sentence.slice(0, position)
    if (/(?:没|没有|别|不要|还没|想|打算|准备|希望|会|能不能|要不要|有没有|是否|是不是)$/.test(before) ||
        /^(?:过|了)?[^，。！？\n]{0,10}(?:吗|没有|没去)/.test(sentence.slice(position + event.length))) return false
    if (together) return shared.test(before)
    const speaker = before.match(/[你您我他她]/g)?.at(-1)
    return (self && speaker === '我') || speaker === '你' || speaker === '您' || shared.test(before)
  }))
}

// “我以前一错就重来”与“你以前一错就重来”是两种不同的断言。
// 一封叙述自己过往的来信不能给收信人添一段相似经历。
function inventsHabit(part, next, letter) {
  // 没有叙述过相处细节的短笺，也容易被扩写成一种熟悉的腔调、眼神或动作。
  if (/^你(?:说话时)?(?:总是|每次都|一向|向来).{0,14}(?:说|讲|笑|低头|抬头|看我|看着|眨眼|挠头)/.test(part) &&
      !/总是|每次|向来|一向|从小|习惯|常常|老是/.test(letter.context)) return true
  const claim = /(?:以前|过去|从前|那时候)([你我])|([你我])(?:以前|过去|从前|那时候)/.exec(part)
  if (!claim) return false
  const action = part.slice(claim.index + claim[0].length)
  // “从前你弹错一个音，手就停了”把触发条件和反应写在同一句的两半。
  const reaction = action.length > 0 && action.length <= 12 && /^[^你我他她]{0,5}就(?!算|是)/.test(next)
  if (!reaction && !/^(?:准|肯定|一定|每次|总|向来|一向|一.{1,10}就|动不动|老是|.{1,12}就(?:要|会|得))/.test(action)) return false
  const speaker = claim[1] || claim[2]
  const evidence = letter.context.split(/[。！？!?；;\n]/).filter(line => /从前|以前|过去|那时候|每次|总是|向来|一向/.test(line))
  if (letter.identity.name === '自己') return !evidence.length
  const source = speaker === '我' ? /[你您]|咱俩|咱们|我们/ : /我|咱俩|咱们/
  return !evidence.some(line => source.test(line))
}

// 判断原信或本次获准的附件有没有把收信人写进现场。提问、否定和愿望不是在场证据。
function witnessedTogether(context) {
  return context.split(/[。！？!?；;\n]/).some(line => {
    if (/如果|假如|要是|希望|多想|真想|想象|不在场|没在场|没来|不在那|看不见|没看见|有没有|是不是|吗|在就好了/.test(line)) return false
    return /(?:我们|咱们|咱俩|我[跟和与]你|你[跟和与]我).{0,7}(?:一起|都在)|[你您](?:当时|那天|那年|那时候|以前|昨天)?(?:就|也|一直|曾经|亲眼)?(?:在场|陪我|陪着我|看着我|看见我|听着我|听见我|来过|来了|在那[里儿]|在旁边|在我身边|在门口|站在|坐在|在[，。！\s]|在$)/.test(line)
  })
}

function claimsPresence(sentence) {
  if (/(?:要是|假如|如果|要能|真想|但愿|仿佛|就像|好像|想象|希望).{0,12}(?:我|自己)(?:那天|当时|也|就|真|能|可以){0,3}(?:在|站|坐|看|听)/.test(sentence)) return false
  if (/(?:信纸|隔着纸|信里的|读到你|看到你写|纸上|梦里|眼前仿佛)/.test(sentence)) return false
  const claim = /我(?:那天|当时|那一刻|那会儿|当年|昨天|昨晚|也|就|一直|正好|恰好|其实|真的|还){0,4}(?:在场|(?:站|坐|蹲|守|等)?在(?:门口|门外|台下|旁边|现场|那里|那儿|你[身旁背面左右后前]|[^\s，,。！？]{1,6}(?:边|旁|后面|角落)))/
  const observed = /(?:看着|看见|看到|望着|听着|听见|听到|目送)你(?!写|信中|信里|说起)/
  const pastScene = /那天|那一刻|当时|那会儿|当年|昨天|昨晚|上回|那次/
  return /我(?:那天|当时|也|就|曾经|是){0,3}亲(?:眼|耳)(?:看见|看着|见到|听见|听到)你(?!写)/.test(sentence) ||
    (claim.test(sentence) && (observed.test(sentence) || pastScene.test(sentence)))
}

// 读到的细节可以打动回信人，却不会自动变成回信人目睹过的场景。
function inventsWitness(text, { identity, context }) {
  if (identity.name === '自己') return false
  const sentences = text.split(/[。！？!?；;\n]/)
  if (sentences.some(claimsPresence) && !witnessedTogether(context)) return true
  if (/(?:我们|咱们|咱俩|我[跟和与]你|你[跟和与]我).{0,8}(?:一起|当时|那天|那年|去过|都在)|[你您](?:当时|那天|那年|那时候|以前)?(?:也在|就在|陪我|在场|看见|见过|还记得)|还记得.{0,8}(?:那次|那天|那年)/.test(context)) return false
  return sentences.some(sentence => {
    if (conditional.test(sentence) || /信里|信中|你写|你说|你告诉我|你提到/.test(sentence)) return false
    const claimsImage = /(?:我|现在|如今|有点|已经|都|快)(?:早就|也|还|快|有点|已经){0,3}(?:记不清|记不太清|记得)[^，,]{0,20}(?:样子|模样|身影|背影|神情|动作)/
    const fading = /(?:样子|模样|身影|背影|神情|动作).{0,9}(?:[想记]不(?:大|太)?(?:清|起来|起了)|模糊了)|我(?:早已|早|已经|如今|现在|有点){0,3}(?:想不(?:太)?清|想不起|记不起)[^，,]{0,20}(?:样子|模样|身影|背影|神情|动作)/
    const watched = /(?:只|还|清楚地|清清楚楚地)记得你(?:那时|当时|那天|那会儿)?(?:站在|坐在|蹲在|跑过|走进|转身)/
    return claimsImage.test(sentence) || fading.test(sentence) || watched.test(sentence)
  })
}

// 原信说一家店今天还开着，并没有说明十年后它会怎样。按地点和变化一起核对。
function inventsPlace(part, context) {
  const state = /(小卖部|店铺|铺子|车站|站台|学校|老屋|房子|影院|书店|小店|餐馆|面馆|商店|街道|老街|那家店)(?:现在|如今|后来|早就|早已|早|已经|都|也|被|又|还|一直){0,4}(不在了|没了|关门了|倒闭了|搬走了|拆了|拆掉了|拆除|改成了|换了招牌|开着)/
  const match = state.exec(part)
  if (!match || /也许|大概|可能|说不定|不知|是不是|会不会|吗|[?？]/.test(part)) return false
  const [, place, change] = match
  return !context.split(/[。！\n]/).some(line => line.includes(place) && line.includes(change) && !/[?？]|会不会|是不是|也许|要是/.test(line))
}

function inventsUpdate(text, letter) {
  const { cues } = letter
  if (inventsWitness(text, letter)) return true
  const places = text.split(/(?<=[。！？!?；;])|[，,\n]/)
  if (places.some(part => !conditional.test(part) && inventsPlace(part, letter.context))) return true
  for (const sentence of text.split(/[。！？!?；;\n]/)) {
    if (!sentence) continue
    const parts = sentence.split(/[，,：:]/).map(part => part.trim())
    for (const [index, part] of parts.entries()) {
      if (conditional.test(part)) continue
      if (inventsHabit(part, parts[index + 1] || '', letter)) return true
      // 否定式也会凭空交代十年间的生活。它与“现在不想喝”这种心情不同。
      const stopped = /我(?:后来|从此|从那以后|这些年|这十年)(?:就|也|一直|再也|都|再){0,3}(没再|没有再|再也没|没)(?:有)?(喝|吃|买|去|见|坐|弹|唱|听|回|用)过/.exec(part)
      if (stopped && !letter.context.includes(stopped[1] + stopped[2] + '过')) return true
      if (!cues.scene && /我(?:已经|还|刚|早就)?替你(?:尝|试|喝|吃|看)过了/.test(part) &&
          !/你.{0,6}(?:替我|帮我).{0,5}(?:尝|试|喝|吃|看)过/.test(letter.content)) return true
      // “十年前，我也等过”与“我十年前也等过”一样。只跨过独立的时间状语。
      const previous = parts[index - 1]
      const timeOnly = previous && (previous.match(past) || previous.match(recent))?.[0] === previous
      const clause = timeOnly ? previous + part : part
      const when = clause.match(past)?.[0] || clause.match(recent)?.[0]
      if (!when || !/我|咱们|咱俩/.test(part) || canImagine(cues, when, part)) continue
      if (/我(?:最近|这阵子|这几天|近来)(?:也|正好|恰好|刚好)*(?:有|遇到|碰到|发生了)(?:了)?(?:一件|件|一桩|类似)/.test(part)) return true
      const start = clause.indexOf(when) + when.length
      const match = activity.exec(clause.slice(start))
      if (!match) continue
      const event = match[0]
      const offset = start + match.index
      const before = clause.slice(0, offset)
      const after = clause.slice(offset + event.length)
      const together = shared.test(before)
      if ((!together && before.match(/[你您我他她]/g)?.at(-1) !== '我') ||
          /(?:没(?:有)?|不曾|还没|想|打算|准备|可以|不敢|不能|别|能不能|一定要|愿意)$/.test(before)) continue
      // 单字“去”只认明确出行，跳过“回不去”“过去”“写下去”等。
      if (event === '去' && !/(?:我|咱们|咱俩|回|次|前|年|天|晚|周|月|才|也|还|又|一起|亲自|专程|刚好)$/.test(before)) continue
      if (event === '看见' && /^(?:了)?(?:你写|你说|信里|这封信|这句话)/.test(after)) continue
      if (event === '等了' && /^(?:这封信|这么久|好久|很久|十年|你这句话)/.test(after)) continue
      if (!supported(event, when, together, letter)) return true
    }
  }
  return false
}

module.exports = { sceneRequest, inventsUpdate }
