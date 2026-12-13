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
  note: {
    recipient: '十年后的妹妹', salutation: '小芽',
    note: '我们小时候管楼下的电风扇叫直升机。',
    memory: '小学放暑假，在阳台剪纸飞机。她总折歪左边的翅膀。',
    content: '今天我也折了一只纸飞机。左边多折了一道，飞起来绕了个弯，倒落到我怀里了。'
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
  require('../config').loadEnv()
  const { generateLetterReply } = require('../services/ai')
  const { formatReply, letterIdentity } = require('../services/letterIdentity')
  for (const id of new Set(ids)) {
    const input = samples[id]
    const start = Date.now()
    const result = await generateLetterReply(input)
    const { signer } = letterIdentity(input.recipient, input.salutation)
    const text = result && formatReply(result.reply, signer)
    if (!text) throw new Error(id + ' 未收到完整回信，已停止后续请求')
    console.log('\n[' + id + '] ' + (Date.now() - start) + 'ms\n' + text + '\n')
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
