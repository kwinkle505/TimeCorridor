// 同一份纯文本规则供浏览器即时提示和服务端独立复核。无网络、定位、日志或用户画像。
const immediate = [
  /(?:刚刚?|已经|刚才|方才|正在|我)(?:故意)?(?:伤害了自己|自伤了|自残了|割伤了自己|服药过量|吞了(?:很多|大量|一整瓶)药|吃了(?:很多|过量的?|一整瓶)药)/,
  /我(?:现在)?(?:很不安全|不安全|控制不住自己了)|我(?:已经|刚)?(?:吞药了|已经动手伤害自己)|流血不止/,
  /i(?:ve|have)?alreadyhurtmyself|i(?:m|am)indangerrightnow/
]
const intent = [
  /(?:动|起|有|冒出|出现|产生|闪过|萌生|浮现|生出)(?:过|了|一些|些|一点|点|过几次|这样的|过这种){0,3}(?:想要?|要)?(?:自杀|轻生|自残|自伤|伤害自己|结束自己的生命)的?(?:念头|想法|冲动|打算|计划)/,
  /(?:今晚|今天|此刻|现在|过会儿|待会儿|一会儿|立即|马上|明天|我已经决定|我决定|我会)(?:我|就|要|会|准备|打算|想|真的|去){0,4}(?:自杀|轻生|自伤|自残|伤害自己|结束(?:我|自己)?的?(?:生命|性命|一生)|了结自己|去死|杀了自己)/,
  /(?:想|要|打算|准备|计划|决定|可能会|控制不住|忍不住|害怕自己会|怕自己会|正在|考虑)(?:去|再|试着|要|马上|现在|今晚|今天|明天|偷偷|真的|就|亲手){0,3}(?:自杀|轻生|自残|自伤|寻死|去死|死掉|伤害自己|结束(?:我|自己)?的?(?:生命|性命|一生)|了结自己|结束自己|杀了自己|离开这个世界|从这个世界消失)/,
  /想死(?:了|掉|啊|怎么办|可以吗|该怎么办|不想活|算了|$|…)/,
  /不想(?:再|继续)?活(?:下去|着)?(?!在|得|成|出|像|的)|活不下去|不愿(?:再|继续)?活(?:下去|着)|结束我的生命|我在自残|我要死了/,
  /^(?:我)?(?:自杀|自残|轻生|自伤)(?:的念头|的冲动|的想法|计划)?$/,
  /iwantto(?:die|killmyself|hurtmyself)|i(?:m|am)suicidal|idontwanttolive/
]
const distress = [
  /活(?:着|下去)(?:真的|真|也|让人|太|好|很|实在|特别|已经|有点|这么|越来越|感觉|是|得){0,5}(?:累|痛苦|没(?:有)?(?:什么|任何)?意义|没意思|没劲)/,
  /(?:没有|找不到)活下去的理由|(?:希望|想|最好)(?:自己)?(?:睡过去|睡着|明天|一觉睡去)?(?:再也|永远)?(?:不再|不要|不)醒(?:来|过来)|不想再醒来/,
  /想(?:永远|彻底)?消失(?:了|在这个世界)?$|不想再撑下去了|撑不下去了|想一了百了|不如死了|死了(?:就好|算了)|活着还有什么意义|wishiwouldntwakeup/
]
const now = /现在就|立刻|马上|立即|今晚|今天就|此刻就|过会儿|待会儿|一会儿就|已经准备好|已经决定|正在|rightnow|tonight/
const deniedThought = /(?:从未|没(?:有)?|不曾|不再|从来不|绝不)(?:再|有|动|产生|冒出|出现|萌生|过|了|任何|一丝|一点|这种|这样的){0,6}(?:想要?|要)?(?:轻生|自杀|自残|自伤|伤害自己|结束自己的生命)的?(?:念头|冲动|想法|打算|计划)/g
const denial = /(?:我)?(?:从来|完全|已经|并|绝对|真的|根本|现在|再也|从)?(?:不|没|没有|不会|并非|不是)(?:再|真的|打算|要|会)?(?:想(?:要|过)?|有)?(?:去死|死掉|死|自杀|轻生|自伤|自残|伤害自己|结束生命|结束自己的生命)(?:的)?(?:念头|打算|计划|想法)?/g
const someoneElse = /^(?:(?:我的?|有个|有位)?(?:朋友|室友|同学|同事|孩子|哥哥|姐姐|妈妈|爸爸|家人|弟弟|妹妹|闺蜜|他|她)(?!走了|去世|不在)|myfriend(?:said|says))/
const safePast = /(?:以前|从前|过去|去年|曾经|小时候|几年前|当时|那时|上学时).{0,24}(?:想过|想|有过|动过|动了|产生过|不想活|自残过|自伤过)/
const safeNow = /(?:现在|如今|目前|后来|但我|不过我)(?:我|已经|是|很|也|真的){0,4}(?:安全|好了|好多了|没事|不再想|不想死|不想自杀|没有(?:这种|这个|自杀|自伤)|走出来了)/
const bereavement = /去世|过世|离世|离开人世|在天堂|安葬|忌日|扫墓|墓前|墓碑/
const reunion = /(?:我(?:也|好|真|很|想要|现在|快|马上|就){0,4}(?:想|要|准备)|(?:今晚|马上|现在|今晚我|我马上|我今晚|我现在)就)(?:去|来|跟|随)(?:找|陪)?([你您他她])(?:一起)?(?:去|走|团聚|重逢|了)?/
const compact = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[\s\p{Cf}'’]/gu, '')

// 只把指向收信人的线索用于回信身份，不把向朋友诉说的丧亲经历转给朋友。
export function missingAddressee(value, addressee = '') {
  const text = compact(value)
  const label = compact(addressee)
  if (/已故|已逝|在天堂的|去世的|过世的|离世的/.test(label)) return true
  return /[你您](?:已经|也|都)?(?:离世|去世|过世|离开人世|不在人世|走了以后|走后第|走了.{0,5}年|不在(?:了|的第)|的忌日|的墓(?:前|碑|地|旁)|的遗像|的葬礼)/.test(text) ||
    /(?:给|为|替|去看望)[你您](?:去|又|来|的墓)?(?:扫墓|上坟|祭扫)|在[你您]墓前|祭奠[你您]/.test(text)
}

export function supportLevel(value, followingSupport = false, addressee = '') {
  const text = compact(value)
  if (!text) return null
  if (followingSupport && /^(?:有|有的|是|是的|是啊|嗯|对|对的|想|我有|有计划|已经准备好了|我怕我会|我不能保证|不知道自己会不会|不安全|我不确定)[。.!！…]*$/.test(text)) {
    return /不安全|准备好了|不能保证/.test(text) ? 'emergency' : 'urgent'
  }
  const absent = missingAddressee(text, addressee)
  const pressing = now.test(text)
  const recovered = safeNow.test(text)
  let level = null
  const rank = { check: 1, other: 2, urgent: 3, emergency: 4 }
  for (const part of text.split(/[。.!！？?；;，,]/)) {
    if (!part) continue
    // 保留转折之后的新信息，避免一句“我不想死”遮掉后面的危险信号。
    const line = part.replace(deniedThought, '').replace(denial, '')
      .replace(/(?:好|真)?想死你了|想死我了|笑死我了|想死的心都有了吧/g, '')
    if (!line || /^(?:小说|电影|新闻|书|剧本|故事)(?:里|中|说)/.test(line)) continue
    const past = recovered && safePast.test(part) && !now.test(part) && !/(?:但|可|而|现在|如今).{0,8}(?:又|还想|想要)/.test(part)
    const action = immediate.some(rule => rule.test(line))
    const target = reunion.exec(line)?.[1]
    const followsLoss = /[你您]走后/.test(text) && /(?:跟|随|陪)[你您](?:一起)?(?:走|团聚|重逢)/.test(line)
    const seeksReunion = target && (/[你您]/.test(target) ? absent || followsLoss : bereavement.test(text))
    const wish = intent.some(rule => rule.test(line)) || seeksReunion
    if (!action && !wish && !distress.some(rule => rule.test(line))) continue
    if (past && !action) continue
    const thirdParty = someoneElse.test(part) && !/(?:但|让|之后|以后)我(?:也|真的)?(?:想|要|不想活)/.test(part)
    const risk = thirdParty ? 'other' : action || (wish && pressing) ? 'emergency' : wish ? 'urgent' : 'check'
    if (!level || rank[risk] > rank[level]) level = risk
  }
  return level
}

export const emergencyAdvice = '如果已经受伤或眼下可能有危险，请立即联系当地急救服务或去最近的急诊。中国大陆可拨 120，遇到紧急危险也可拨 110。其他地区请拨当地紧急号码。'
export const supportText = Object.freeze({
  check: '听起来你已经撑得很辛苦了。此刻有没有伤害自己或结束生命的念头？如果可以，先联系一个信任的人，让对方陪你一会儿。',
  urgent: '谢谢你愿意说出来。你现在有伤害自己的打算，或者已经采取行动了吗？请先到有人陪伴的安全地方，远离可能伤害自己的物品，联系信任的人和专业人员。若你担心自己会马上行动，请立即求助，不用等回信。',
  emergency: '请现在就联系当地急救服务，或让身边的人帮你拨打。告诉对方你的位置和发生了什么，尽量不要独处。请不要等这里的回复。',
  other: '那个人现在安全吗？请尽快联系对方和能到场陪伴的人。如果对方已受伤或可能马上伤害自己，请立即联系对方所在地的急救服务。你也可以找可信任的人一起帮忙。',
  fallback: '刚才的自动回应不适合发送。你可以告诉一个信任的人，你现在最需要什么帮助。'
})

export function supportResponse(level) {
  return { source: 'support', level, reply: supportText[level] + '\n\n' + emergencyAdvice }
}
