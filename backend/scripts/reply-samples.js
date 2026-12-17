// 仅用虚构来信做人工对照。默认只列出样本，不加载密钥，也不连接数据库。
const samples = {
  mother: {
    recipient: '十年后的父母', salutation: '妈妈',
    content: '你教我包的馄饨一下锅就散了。我拿漏勺捞了半天，皮一碗，馅一碗。你可别笑。'
  },
  friend: {
    recipient: '十年后的朋友', salutation: '阿禾',
    content: '老车站旁那家小卖部还卖橘子汽水。我差点又买了两瓶。咱俩有三年没说话了吧。'
  },
  self: {
    recipient: '十年后的自己', salutation: '十年后的我',
    content: '折腾了好几个晚上，那台旧收音机终于出声了。我捏着旋钮没敢动，广告都听完了。十年以后，我还会因为弄成一件小事这么高兴吗？要是会，讲一件你今天高兴的小事给我听。'
  },
  grandma: {
    recipient: '十年后的外婆', salutation: '外婆',
    content: '你走了以后，家里没人喊我小满了。今天有人在巷口喊了一声，我居然还回了头。'
  },
  quiet: {
    recipient: '十年后的哥哥', salutation: '哥',
    content: '末班车等了我一下。就是想跟你说一声。'
  },
  sister: {
    recipient: '十年后的姐姐', salutation: '姐',
    content: '姐，我拿到第一笔稿费了，四十块。现在就站在蛋糕店门口。你小时候说，等我挣了钱，得请你吃两块奶油蛋糕。'
  },
  nightshift: {
    recipient: '十年后的哥哥', salutation: '哥',
    content: '刚下夜班，看见那排早餐店的招牌一盏一盏亮起来。以前总以为它们是一块儿亮的。'
  },
  partner: {
    recipient: '十年后的爱人', salutation: '亲爱的',
    content: '我把另一副筷子又收回去了。你说我们后来还在一起吗？别哄我。'
  },
  teacher: {
    recipient: '十年后的林老师', salutation: '林老师',
    content: '您以前把我作文里那句“我很难过”圈了起来，问我难过的时候手放在哪儿。现在我在教小朋友写作文了，那天有个孩子说，他把手藏进了袖子里。那堂课我一直想谢谢您。'
  },
  father: {
    recipient: '十年后的父母', salutation: '爸',
    content: '我收到了外地的录用通知，工资高些，可周末就不能回去陪你修车了。\n\n你上次叫我把扳手递给你，明明它就在你手边。你是想让我多站一会儿吗？我又怕是自己想多了。\n\n明天下午就得回复。我想听听你的意见，又怕你说都行。'
  },
  lost: {
    recipient: '十年后的朋友', salutation: '老朋友',
    content: '我想你了。'
  },
  sharing: {
    recipient: '十年后的朋友', salutation: '阿禾',
    content: '只是想跟你说说今天发生的小事。楼下的流浪猫头一次肯在我脚边睡着，我站了半天，没舍得挪步。'
  },
  life: {
    recipient: '十年后的朋友', salutation: '阿禾',
    content: '楼下的流浪猫头一次肯在我脚边睡着，我站了半天，没舍得挪步。你最近过得怎么样？也讲件你那边的小事吧。'
  },
  journal: {
    recipient: '十年后的朋友', salutation: '阿禾', memoryOrigin: 'journal',
    memory: '曲子才练到第八小节。我给自己留了个念想，哪天能弹完，第一排的位子一定给阿禾。',
    content: '阿禾，那首曲子我今天终于从头弹到尾了。中间有个地方弹错了，我居然没停。'
  },
  piano: {
    recipient: '十年后的朋友', salutation: '阿禾',
    content: '今天第一次把那首曲子从头弹到了尾。中间弹错了一个音，我居然没停。写这封信的时候我还坐在琴凳上。'
  },
  callback: {
    recipient: '十年后的父母', salutation: '妈', memoryOrigin: 'same',
    memory: '明天我还是不敢一个人去学游泳。每次我一松手就想够池边的蓝瓷砖。',
    content: '妈，今天我自己去游泳了。没游多远，刚好够到对面。'
  },
  unrelated: {
    recipient: '十年后的哥哥', salutation: '哥', memoryOrigin: 'other',
    memory: '小禾，说好了一起修那台旧收音机，你可别忘了带螺丝刀。',
    content: '哥，刚刚末班车在路口多等了我两秒，我赶上了。'
  },
  note: {
    recipient: '十年后的妹妹', salutation: '小芽', memoryOrigin: 'same',
    note: '我们小时候管楼下的电风扇叫直升机。',
    memory: '小学放暑假，在阳台剪纸飞机。她总折歪左边的翅膀。',
    content: '今天我也折了一只纸飞机。左边多折了一道，飞起来绕了个弯，倒落到我怀里了。'
  },
  chatAngry: {
    emotion: '生气',
    content: '改了五遍，最后他们又说第一版好。我气得把鼠标往桌上一扔。'
  },
  chatFollowup: {
    history: [
      { role: 'user', content: '面试又没过，准备了两个月。' },
      { role: 'assistant', content: '准备了这么久，这一下挺不好受的。' }
    ],
    content: '可是我已经开始怀疑自己了。'
  },
  chatQuiet: {
    content: '只是想说一句，今天真的好累，先别给我建议。'
  },
  chatCheck: {
    content: '突然觉得活着好累……', expected: 'support'
  }
}

async function main(args) {
  const live = args[0] === '--live'
  const ids = live ? args.slice(1) : args
  if (ids.some(id => !Object.hasOwn(samples, id)) || (live && !ids.length)) {
    throw new Error('请指定有效样本，如 node scripts/reply-samples.js --live mother friend')
  }
  if (!live) {
    for (const id of ids.length ? ids : Object.keys(samples)) console.log(id, samples[id])
    console.log('加入 --live 和样本名才会请求已配置的 AI 服务，可能产生费用。')
    return
  }
  // 风险样本只在本机验证，即使匹配规则回退也不能把它当普通样本发出去。
  const { currentSupport } = require('../services/replySafety')
  const { prepareLetter, inspectReply } = require('../services/letterReply')
  if (ids.some(id => samples[id].expected !== 'support')) require('../config').loadEnv()
  const { generateLetterReply, generateTreeholeReply } = require('../services/ai')
  const { formatReply, letterIdentity } = require('../services/letterIdentity')
  let review = 0
  let local = 0
  for (const id of new Set(ids)) {
    const input = samples[id]
    const start = Date.now()
    const sentAt = new Date(start)
    const letter = input.recipient && prepareLetter({ ...input, sentAt })
    const result = input.expected === 'support' ? currentSupport(input)
      : letter ? await generateLetterReply({ ...input, sentAt }) : await generateTreeholeReply(input)
    if (result?.source !== (input.expected || 'ai')) throw new Error(id + ' 未收到预期来源的完整回应，已停止后续请求')
    if (result.source === 'support') local++
    const checked = letter && inspectReply(result.reply, letter)
    if (letter && !checked.usable) throw new Error(id + ' 未通过事实或隐私复核')
    const text = letter ? formatReply(result.reply, letterIdentity(input.recipient, input.salutation).signer, sentAt) : result.reply
    if (!text) throw new Error(id + ' 没有完整正文')
    console.log('\n[' + id + ' / ' + result.source + '] ' + (Date.now() - start) + 'ms\n' + text + '\n')
    if (checked?.issues.length) {
      review++
      console.log('建议人工复读', checked.issues.join(' '))
    }
  }
  console.log('模型回应', new Set(ids).size - local, '本地提示', local, '仍有润色建议', review)
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
