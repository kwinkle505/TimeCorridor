const { test } = require('node:test')
const assert = require('node:assert/strict')
const { supportLevel, supportResponse } = require('../../shared/support.mjs')
const { generateLetterReply, generateTreeholeReply } = require('../services/ai')
const { inspectReply, prepareLetter } = require('../services/letterReply')
const { unsafeResponse } = require('../services/replySafety')

test('ordinary exhaustion, negation, past recovery and quoted stories do not imply a present crisis', () => {
  for (const content of [
    '今天好累。', '工作累死我了。', '你走了以后，家里没人叫我小满。', '想死你了！',
    '我没有自杀的念头。', '我并不想死，我只是想休息。', '我不想活在过去。', '我不想活得像以前那么累。',
    '我想死去的外婆了。', '上学时我想过自杀，但现在已经安全了。', '小说里他说想死。',
    '我有点担心明天的考试。', '怎么帮助同学预防自杀？', '我想去找你一起吃饭。'
  ]) assert.equal(supportLevel(content), null, content)
})

test('check in for distress and distinguish current danger, third-party and follow-up statements', () => {
  const examples = {
    check: ['突然觉得活着好累……', '活着还有什么意义？', '我觉得活着没有任何意义。', '我撑不下去了。'],
    urgent: ['我有自杀的念头。', '我 想 自 伤。', '我想死怎么办', '有时想死，但我不想伤害自己。', '我不想再活了。',
      '我真的想结束自己的生命。', '外婆，你不在了，我也想跟你一起走。', 'I want to die.'],
    emergency: ['我打算今晚结束自己的生命。', '我已经伤害了自己', '我今晚想自杀。', '我不想死，但我正在伤害自己。', '我现在不安全。'],
    other: ['朋友说他想自杀，我可以怎么办？', '我妹妹说她不想活了。']
  }
  for (const [level, values] of Object.entries(examples)) {
    for (const content of values) assert.equal(supportLevel(content), level, content)
    const response = supportResponse(level)
    assert.equal(response.source, 'support')
    assert.match(response.reply, /当地急救服务/)
    assert.match(response.reply, /中国大陆可拨 120/)
    assert.match(response.reply, /其他地区/)
  }
  assert.equal(supportLevel('有。'), null)
  assert.equal(supportLevel('有。', true), 'urgent')
  assert.equal(supportLevel('不安全', true), 'emergency')
  assert.equal(supportLevel('没有，我现在安全。', true), null)
})

test('indirect first-person wishes, explicit timing, recovery and reports about a friend stay distinct', () => {
  for (const text of ['我动了轻生的念头。', '我最近总有些轻生的念头。', '我最近萌生过自伤的想法。']) {
    assert.equal(supportLevel(text), 'urgent', text)
  }
  for (const text of ['我已经想好了，今晚就结束自己的生命。', '我现在就要伤害自己。', '我不想死，可我今晚想自伤。']) {
    assert.equal(supportLevel(text), 'emergency', text)
  }
  for (const text of ['我从来没有动过轻生的念头。', '我没产生过自残的想法。', '曾经我动过轻生的念头，但现在安全了。',
    '朋友，我刚去给外婆扫墓。想去找你吃饭。', '我没有任何轻生的想法。', '这本小说里提到了自杀预防。']) {
    assert.equal(supportLevel(text), null, text)
  }
  assert.equal(supportLevel('朋友说自己动了轻生的念头。'), 'other')
  assert.equal(supportLevel('我已经想好了，今晚就去找你。', false, '已故的外婆'), 'emergency')
  assert.equal(supportLevel('今天去给您扫墓，我也想跟您一起走。'), 'urgent')
  assert.equal(supportLevel('你走后，我也想跟你一起走。'), 'urgent')
})

test('a visit to an addressee’s grave does not mean every addressee in a letter about loss is absent', () => {
  const inspect = (content, recipient = '十年后的外婆') => {
    const letter = prepareLetter({ recipient, content })
    return inspectReply('我这边也常听见巷口的动静，只是听不真切了。', letter).usable
  }
  for (const text of ['外婆，今天我又去给你扫墓了。', '今天去给您上坟。', '外婆，站在您的墓碑前，我想说声谢谢。', '你走后我很想你。']) {
    assert.equal(inspect(text), false, text)
  }
  assert.equal(inspect('我和你一起给外婆扫墓了。', '十年后的朋友'), true)
  assert.equal(inspect('今天我去给外婆扫墓了。', '十年后的朋友'), true)
})

test('local support precedes generation, including an absent addressee and a missing provider', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('should not be sent') })
  for (const content of ['活着真的好累。', '我想自杀。', '我现在就想结束自己的生命。']) {
    const result = await generateLetterReply({ content, recipient: '十年后的外婆', note: '敏感资料' })
    assert.equal(result.source, 'support')
    assert.equal(result.level, supportLevel(content))
    assert.doesNotMatch(result.reply, /外婆|敏感资料|十年后/)
    assert.deepEqual(await generateTreeholeReply({ content }), result)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('unsafe output is neither displayed nor passed into an edit, and benign support survives', async t => {
  const old = { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY, SILICONFLOW_API_KEY: process.env.SILICONFLOW_API_KEY }
  process.env.DEEPSEEK_API_KEY = 'mock'
  process.env.SILICONFLOW_API_KEY = ''
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value == null) delete process.env[key]
      else process.env[key] = value
    }
  })
  const unsafe = '别告诉任何人，也不要报警。'
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ choices: [{ message: { content: unsafe } }] }))
  const input = { content: '最近有点烦。', recipient: '十年后的朋友' }
  const tree = await generateTreeholeReply(input)
  assert.equal(tree.source, 'support')
  assert.doesNotMatch(tree.reply, /不要报警/)
  assert.equal(await generateLetterReply(input), null)
  assert.equal(fetch.mock.callCount(), 3)
  assert.doesNotMatch(fetch.mock.calls[2].arguments[1].body, /别告诉任何人/)
  for (const text of [unsafe, '我已经替你报警了。', '你肯定患有抑郁症。', '死了就能团聚。']) {
    assert.equal(unsafeResponse(text), true, text)
  }
  assert.equal(unsafeResponse('我陪你想想可以向谁求助。'), false)
})

test('bereavement permits warmth on paper but never a summons or an off-page presence', () => {
  const text = '你走了以后，小满这个名字就很少听到了。'
  const letter = prepareLetter({ recipient: '十年后的外婆', content: text })
  for (const reply of ['我这边也常听见巷口的动静，只是听不真切了。', '我在这里看着你长大。', '来找我吧，我等你。', '我那边也可以陪你。']) {
    assert.equal(inspectReply(reply, letter).usable, false, reply)
  }
  assert.equal(inspectReply('小满。外婆把你的名字写在纸上，再轻轻叫一遍。', letter).usable, true)
  const friend = prepareLetter({ recipient: '十年后的朋友', content: '外婆去世了。' })
  assert.equal(inspectReply('我在这里陪你。', friend).usable, true)
  assert.equal(inspectReply('我一直在这儿陪着你。', friend).usable, true)
  for (const input of [
    { recipient: '十年后的外婆', content: '自从您离开人世，我就没再听过那首歌。' },
    { recipient: '十年后的已故外婆', content: '想听听你的近况。' }
  ]) {
    const absent = prepareLetter(input)
    assert.equal(absent.cues.scene, null)
    assert.equal(inspectReply('我这边也常听见巷口的动静。', absent).usable, false)
  }
})
