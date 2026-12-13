const { test } = require('node:test')
const assert = require('node:assert/strict')
const { prepareLetter, inspectReply } = require('../services/letterReply')
const { formatReply } = require('../services/letterIdentity')
const { generateLetterReply } = require('../services/ai')

const mother = { recipient: '十年后的父母', salutation: '妈妈', content: '我包的馄饨全散了。' }

function provider(t, drafts, backup = false) {
  const before = { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY, SILICONFLOW_API_KEY: process.env.SILICONFLOW_API_KEY }
  process.env.DEEPSEEK_API_KEY = 'primary-test'
  process.env.SILICONFLOW_API_KEY = backup ? 'backup-test' : ''
  t.after(() => {
    for (const key of ['DEEPSEEK_API_KEY', 'SILICONFLOW_API_KEY']) {
      if (before[key] == null) delete process.env[key]
      else process.env[key] = before[key]
    }
  })
  let index = 0
  return t.mock.method(global, 'fetch', async () => {
    const content = drafts[index++]
    if (!content) throw new Error('fixture timeout')
    return Response.json({ choices: [{ message: { content } }] })
  })
}

test('only the original sender can be addressed by name, with mutual forms of address allowed', () => {
  const mom = prepareLetter(mother)
  for (const text of ['妈妈，你别急。', '亲爱的妈妈：\n没事。', '我是你爸爸。', '我是十年后的你。']) {
    assert.equal(inspectReply(text, mom).usable, false, text)
  }
  assert.equal(inspectReply('妈妈也想尝尝。', mom).usable, true)
  const oldFriend = prepareLetter({ content: '好久不见', recipient: '十年后的朋友', salutation: '老朋友' })
  assert.equal(inspectReply('老朋友，好久不见。', oldFriend).usable, true)
  const named = prepareLetter({ content: '我想你了', recipient: '十年后的朋友', salutation: '阿禾' })
  assert.equal(inspectReply('阿禾，我也想你。', named).usable, false)
  assert.equal(inspectReply('我也想你。', named).usable, true)
})

test('private context can support a detail for this letter only', () => {
  const text = '你小时候跟外婆一起包的那一锅，我也想尝尝。'
  const supported = prepareLetter({ ...mother, memory: '小时候我和外婆包馄饨。' })
  assert.equal(inspectReply(text, supported).usable, true)
  assert.equal(inspectReply(text, prepareLetter(mother)).usable, false)
  const attached = prepareLetter({ ...mother, note: '外婆也爱吃馄饨。' })
  assert.equal(inspectReply('你外婆也爱吃。', attached).usable, true)
  assert.equal(inspectReply('你外婆也爱吃。', prepareLetter(mother)).usable, false)
  assert.equal(inspectReply('你外婆去世了。', attached).usable, false)
})

test('new family members, invented quotes and bereavements prompt an actual rewrite', async t => {
  const final = '我没笑。给我盛一碗，皮和馅我都要。'
  const fetch = provider(t, ['你外婆站在旁边。她现在不在了。', final])
  const result = await generateLetterReply(mother)
  assert.equal(result.reply, final)
  assert.equal(fetch.mock.callCount(), 2)
  const revision = JSON.parse(fetch.mock.calls[1].arguments[1].body).messages
  assert.match(revision[0].content, /亲属和生死/)
  assert.doesNotMatch(JSON.stringify(revision), /你外婆|站在旁边/)
  const letter = prepareLetter(mother)
  assert.equal(inspectReply('你还非说那是“站岗”。', letter).usable, false)
  assert.equal(inspectReply('你小时候也这样。', letter).usable, false)
  assert.equal(inspectReply('她已经不在了。', letter).usable, false)
})

test('a rejected draft never falls back to that draft on timeout and gets only one revision across providers', async t => {
  const invalid = '妈妈，我也想你。'
  const fetch = provider(t, [invalid, null, invalid], true)
  assert.equal(await generateLetterReply(mother), null)
  assert.equal(fetch.mock.callCount(), 3)
  assert.deepEqual(fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages.length), [2, 2, 2])
})

test('a shorter rewrite with a new role error never displaces a usable original', async t => {
  const draft = '你问的那句，我答：我猜你是想泡茶。'
  provider(t, [draft, '我是十年后的你。'])
  assert.equal((await generateLetterReply(mother)).reply, draft)
})

test('only an invitation to imagine today permits that specific change in tense', () => {
  const input = { recipient: '十年后的自己', content: '说一件你今天开心的小事给我听吧。' }
  const letter = prepareLetter(input)
  assert.equal(letter.cues.imaginedDay, true)
  assert.ok(inspectReply('会。上个月修好了那把伞。', letter).issues.length)
  assert.deepEqual(inspectReply('会。今天我也把一只旧钟修好了。', letter).issues, [])
  const normal = prepareLetter({ ...input, content: '只是想告诉你，今天下雪了。' })
  assert.equal(normal.cues.imaginedDay, false)
  assert.ok(inspectReply('那就好。', normal).issues.length)
  assert.ok(inspectReply('那就好。冷不冷？', normal).issues.length)
})

test('grief and an old teacher’s question preserve the two speakers', () => {
  const grief = prepareLetter({ recipient: '十年后的外婆', content: '你走了以后，没人叫我小满了。' })
  assert.equal(inspectReply('小满，我在天上一直看着你。', grief).usable, false)
  assert.deepEqual(inspectReply('小满。再让我叫一声，小满。', grief).issues, [])
  const teacher = prepareLetter({ recipient: '十年后的林老师', content: '您当时问我，手放在什么地方。' })
  assert.equal(inspectReply('那天你问我这话的时候，我不知道。', teacher).usable, false)
  assert.deepEqual(inspectReply('这回轮到我交作业了。我得再想想。', teacher).issues, [])
})

test('a printed instruction or stray signature cannot become a second ending', () => {
  const date = new Date(2026, 11, 13)
  const text = '给我留一碗。\n\n落款和日期是信纸自带的，我就不另写了。\n—— 妈妈'
  assert.equal(formatReply(text, '妈妈', date), '给我留一碗。\n\n—— 妈妈，于2036年12月13日')
  assert.equal(inspectReply('—— 妈妈', prepareLetter(mother)).usable, false)
  assert.equal(inspectReply('以下是我的回信。', prepareLetter(mother)).usable, false)
})

test('do not invent recent encounters or expand attached details into an unrelated life update', () => {
  const letter = prepareLetter({ recipient: '十年后的朋友', content: '车站还卖橘子汽水。', note: '小时候爱折纸飞机。' })
  assert.equal(inspectReply('我上回经过也看了一眼。', letter).usable, false)
  assert.deepEqual(inspectReply('我倒想跟你再喝一瓶。', letter).issues, [])
  const long = '纸飞机还挺有趣的。'.repeat(13)
  assert.match(inspectReply(long, letter).issues.join(''), /旧记录/)
  const declaration = '你心里其实已经有答案了吧。'
  assert.match(inspectReply(declaration, letter).issues.join(''), /动机/)
})

test('distinguish missing a recipient from telling a friend about a loss', () => {
  const meeting = '哪天得空，我们一道去巷口走走。'
  const absent = prepareLetter({ recipient: '十年后的外婆', content: '你走了以后，我总想再听一次。' })
  assert.equal(inspectReply(meeting, absent).usable, false)
  assert.ok(inspectReply('你问的那件事，我想了很久。', absent).issues.length)
  const present = prepareLetter({ recipient: '十年后的朋友', content: '外婆去世了，我有点想家。' })
  assert.equal(inspectReply(meeting, present).usable, true)
})

test('short greetings get a personal follow-up without padding explicit brief requests', async t => {
  const input = { recipient: '十年后的朋友', content: '我想你了。' }
  const better = '我也想你。真想拉你出去走走，走到哪儿算哪儿。'
  const fetch = provider(t, ['我也想你。', better, '我也想你。'])
  assert.equal((await generateLetterReply(input)).reply, better)
  const revision = JSON.parse(fetch.mock.calls[1].arguments[1].body).messages
  assert.match(revision.at(-1).content, /保留原来的应声/)
  assert.equal((await generateLetterReply({ ...input, content: '想你了。只回我四个字就好。' })).reply, '我也想你。')
  assert.equal(fetch.mock.callCount(), 3)
})

test('an expansion cannot replace a brief reply with invented history or break retries', async t => {
  const input = { recipient: '十年后的哥哥', content: '我想你了。' }
  const fetch = provider(t, ['我也想你。', '你小时候一看见我就往我怀里钻。', '我也想你。', null])
  assert.equal((await generateLetterReply(input)).reply, '我也想你。')
  assert.equal((await generateLetterReply(input)).reply, '我也想你。')
  assert.equal(fetch.mock.callCount(), 4)
})

test('a diary wish is not a mutual promise or evidence of a past habit', () => {
  const input = {
    recipient: '十年后的朋友', salutation: '阿禾',
    content: '那首曲子今天我弹完了。中间错了一个音，没停。',
    memory: '哪天弹完了，第一排的座位想留给阿禾。', memoryOrigin: 'journal'
  }
  const diary = prepareLetter(input)
  assert.match(diary.messages[0].content, /写信人的日记/)
  assert.equal(inspectReply('第一排有我的位置吗？我想听你弹。', diary).usable, true)
  assert.equal(inspectReply('你以前总在错的地方跟自己较劲。', diary).usable, false)
  assert.equal(inspectReply('第一排的位子，我记着呢。', diary).usable, false)
  assert.equal(inspectReply('从前你准要重来一遍。', diary).usable, false)
  assert.equal(inspectReply('你答应过我，要把第一排留给我。', diary).usable, false)
  assert.ok(inspectReply('阿禾收到信了。很想去听。', diary).issues.length > 0)
  const promised = prepareLetter({ ...input, content: '我们说好了，第一排留给你。' })
  assert.equal(inspectReply('咱俩说好了的，我可要坐第一排。', promised).usable, true)
})

test('a family update does not introduce rivalry or offer unsolicited decision advice', () => {
  const update = prepareLetter({ ...mother, content: '我今天一个人游到了泳池对面。' })
  assert.doesNotMatch(update.messages[0].content, /偏心|倾向与理由/)
  assert.equal(inspectReply('家里偏着谁，我不打算装看不见。', update).usable, false)
  const decision = prepareLetter({ ...mother, content: '我该选哪份工作？想听你的意见。' })
  assert.match(decision.messages[0].content, /倾向与理由/)
})

test('a rejected draft that mistakes a journal wish for a promise retries with the letter alone', async t => {
  const final = '真想听你再弹一回，听到最后一个音再使劲给你鼓掌。'
  const fetch = provider(t, ['你答应过我，要把第一排留给我。', final])
  const input = { recipient: '十年后的朋友', salutation: '阿禾', content: '整首曲子我弹下来了。',
    memoryOrigin: 'journal', memory: '第一排想留给阿禾。' }
  assert.equal((await generateLetterReply(input)).reply, final)
  const retry = JSON.parse(fetch.mock.calls[1].arguments[1].body).messages
  assert.equal(retry.length, 2)
  assert.doesNotMatch(JSON.stringify(retry), /第一排|答应过我/)
  assert.ok(retry[1].content.includes(input.content))
})

test('a memory addressed to someone else cannot move an old arrangement to a sibling', async t => {
  const input = { recipient: '十年后的哥哥', salutation: '哥', memoryOrigin: 'other',
    memory: '小禾，说好了一起修那台旧收音机，你可别忘了带螺丝刀。',
    content: '哥，刚刚末班车在路口多等了我两秒，我赶上了。' }
  const invalid = '赶上就好。我这边也记着一件事：螺丝刀我收好了，等哪天咱们坐下来，把那台旧收音机拆开看看。'
  const final = '还好等了这两秒。要是我坐在车上，一准也替你喊一声。'
  const fetch = provider(t, [invalid, final])
  assert.equal((await generateLetterReply(input)).reply, final)
  const retry = JSON.parse(fetch.mock.calls[1].arguments[1].body).messages
  assert.doesNotMatch(JSON.stringify(retry), /螺丝刀|收音机|小禾/)
  const letter = prepareLetter(input)
  for (const text of ['螺丝刀我收好了。', '那台旧收音机到时候咱们试试，螺丝刀也带来。']) {
    assert.equal(inspectReply(text, letter).omitAttachments, true)
  }
  const mentions = prepareLetter({ ...input, content: '哥，我想找把螺丝刀，拆开那台旧收音机。' })
  assert.equal(inspectReply('螺丝刀你拿稳了，我想跟你一块儿修那台旧收音机。', mentions).usable, true)
})

test('an addressee does not narrate a private journal as shared history, while the explicit future self can remember it', () => {
  const input = { recipient: '十年后的朋友', salutation: '阿禾', memoryOrigin: 'journal',
    memory: '曲子才练到第八小节。哪天能弹完，第一排的位子一定给阿禾。',
    content: '那首曲子我从头弹到尾了。' }
  const draft = '那第八小节总算过去了。我有点想坐到第一排，听你再弹一次。'
  assert.equal(inspectReply(draft, prepareLetter(input)).omitAttachments, true)
  const self = prepareLetter({ ...input, recipient: '十年后的自己', salutation: '我' })
  assert.match(self.messages[0].content, /当年你写的日记/)
  assert.equal(inspectReply('我记得那第八小节。你终于弹完了。', self).usable, true)
})
