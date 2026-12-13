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
