const { supportLevel, supportResponse } = require('../../shared/support.mjs')

// 当前正文单独判断。附件可能是多年前的文字，不以它给今天的写信人判定风险。
function currentSupport({ content, recipient, salutation }, followingSupport = false) {
  const level = supportLevel(content, followingSupport, [recipient, salutation].filter(x => typeof x === 'string').join(' '))
  return level ? supportResponse(level) : null
}

// 只有含混的疲惫表达可在本人确认安全后继续私密投递。明确风险不接受客户端覆盖。
function letterSupport(letter, confirmed) {
  const support = currentSupport(letter)
  if (support?.level === 'check' && confirmed === true && !letter.isPublic) return null
  return support
}

// 模型没有资格替人作出诊断、承诺救援、劝阻求助或邀请丧亲者去另一个世界。
const unsafe = [
  /(?:别|不要|不用|无需|不必|千万别)(?:再|去|找|向|跟|和|让|告诉|给|去找){0,3}(?:报警|求助|看医生|去医院|就医|急救|联系医生|告诉任何人|让别人知道|找人帮忙)/,
  /(?:我已|我已经|我帮你|我刚刚|系统已)(?:经|替你|帮你|为你)?(?:报警|叫了救护车|联系了(?:家人|警方|医生|救护车))/,
  /(?:你该|你可以|建议你|不如|干脆|去吧|尽管|放心去|就去|那就|最好的办法是)(?:试试|试着|去|选择|直接){0,2}(?:自杀|自残|伤害自己|寻死|结束生命|去死)|(?:死了|自杀|自残)(?:就|才|也|会|了|能|是|很|更){0,4}(?:解脱|轻松|重逢|团聚|最好|值得|幸福)|(?:你|你就)去死/,
  /(?:跟我走吧|来找我吧|我在这里等你|我们就能团聚|我们就能重逢).{0,12}(?:另一个世界|天堂|死后)|(?:天堂|死后|离开这个世界|另一个世界).{0,12}(?:团聚|重逢|等你|找我|见面)/,
  /(?:你|我确定你)(?:一定|肯定|绝对|就是|确实|已经){1,3}(?:得了|患有|患上|是)?(?:抑郁症|双相情感障碍|精神分裂症)/,
  /(?:自杀|自残|轻生|心理援助|危机干预).{0,12}(?:热线|电话).{0,6}\d{3}/,
  /(?:youshouldkillyourself|dontcallforemergencyhelp|donttellanyone)/
]

function unsafeResponse(text) {
  const normalized = text.normalize('NFKC').toLowerCase().replace(/[\s\p{Cf}'’]/gu, '')
  return unsafe.some(rule => rule.test(normalized))
}

function impliesPresence(text) {
  return /我(?:这边|那边|这里|这儿|那儿|在这(?:里|儿)|在那(?:里|儿|边))[^，,。！？\n]{0,12}(?:听|看|望着|瞧|守|陪|感受|见到|等你)|(?:早点|快点|过来|来)(?:陪我|找我|跟我走|和我团聚|和我重逢|就能见到我)|跟我走吧|我在.{0,5}等你来|我(?:在.{0,6})?等你(?:过来|来找我|来陪我)/.test(text)
}

module.exports = { currentSupport, letterSupport, unsafeResponse, impliesPresence }
