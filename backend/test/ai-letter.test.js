const { test } = require('node:test')
const assert = require('node:assert/strict')
const { generateLetterReply, generateTreeholeReply } = require('../services/ai')

function mockProvider(t) {
  const originalKey = process.env.DEEPSEEK_API_KEY
  process.env.DEEPSEEK_API_KEY = 'test-key'
  t.after(() => {
    if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY
    else process.env.DEEPSEEK_API_KEY = originalKey
  })

  const reply = '那只缺了角的杯子，真舍不得扔的话，就让它继续给你盛螺丝吧。'
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: reply } }]
  }))
  return { fetch, reply }
}

test('letter requests send the writing guidance and the original letter separately', async t => {
  const { fetch, reply } = mockProvider(t)
  const content = '今天扔东西，轮到那只缺了角的杯子，我又放回了抽屉。'

  assert.deepEqual(await generateLetterReply({
    content, recipient: '十年后的自己', moods: [], types: ['vent', 'explore']
  }), { reply, source: 'ai' })
  assert.equal(fetch.mock.callCount(), 1)
  const request = JSON.parse(fetch.mock.calls[0].arguments[1].body)
  assert.deepEqual(request.messages.map(message => message.role), ['system', 'user'])
  const [system, user] = request.messages
  assert.match(system.content, /你和写信人是同一个人/)
  assert.match(system.content, /起笔随你/)
  assert.match(system.content, /有个认真在问的问题，就早点答/)
  assert.match(system.content, /只写一个场景/)
  assert.match(system.content, /省掉开场评语、逐条复述和励志金句/)
  assert.match(system.content, /成败、关系走向、病痛和生死都留白/)
  assert.ok(!system.content.includes(content))
  assert.equal(user.content, '收信人：自己\n\n来信正文：\n' + content)
  assert.ok(user.content.endsWith(content))
})

test('treehole keeps conversation roles separate and resets without context', async t => {
  const { fetch, reply } = mockProvider(t)
  const history = [{ role: 'user', content: '旧车要送人了。' }, { role: 'assistant', content: '那辆蓝色的？' }]
  assert.deepEqual(await generateTreeholeReply({ content: '有点舍不得。', emotion: '难过', history }), { reply, source: 'ai' })
  await generateTreeholeReply({ content: '聊点别的。' })
  const [first, next] = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages)
  assert.deepEqual(first.map(message => message.role), ['system', 'user', 'assistant', 'user'])
  assert.deepEqual(first.slice(1, 3), history)
  assert.match(first[3].content, /难过/)
  assert.match(first[3].content, /有点舍不得。/)
  assert.equal(next.length, 2)
  assert.equal(next[1].content, '聊点别的。')
  assert.doesNotMatch(JSON.stringify(next), /旧车|蓝色/)
})

test('only the selected memory is included as user context for this reply', async t => {
  const { fetch } = mockProvider(t)
  const memory = '2025-09-01 的日记：旧车铃响了'
  await generateLetterReply({ content: '回家了', recipient: '十年后的自己', memory, memoryOrigin: 'journal' })
  await generateLetterReply({ content: '第二封' })
  const [first, next] = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages)
  assert.ok(first[1].content.includes(memory))
  assert.ok(!first[0].content.includes(memory))
  assert.ok(!JSON.stringify(next).includes(memory))
})

test('legacy tone, style and intent fields never direct a reply', async t => {
  const { fetch } = mockProvider(t)
  const content = '今天有点累。'
  await generateLetterReply({ content, tone: 'playful', style: ['laugh'], types: ['joy'], moods: ['幸福'] })
  await generateLetterReply({ content })
  const [legacy, current] = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages)
  assert.deepEqual(legacy, current)
  assert.match(current[0].content, /自己决定语气、篇幅和段落/)
})

test('offline letters return no reply while treehole keeps its labeled fallback', async t => {
  mockProvider(t)
  const backup = process.env.SILICONFLOW_API_KEY
  t.after(() => {
    if (backup === undefined) delete process.env.SILICONFLOW_API_KEY
    else process.env.SILICONFLOW_API_KEY = backup
  })
  delete process.env.DEEPSEEK_API_KEY
  delete process.env.SILICONFLOW_API_KEY
  const result = await generateLetterReply({ content: '今天有点累。' })
  assert.equal(result, null)
  assert.equal((await generateTreeholeReply({ content: '今天有点累。' })).source, 'template')
})

test('an attached note is private to this request and a flagged draft gets one revision', async t => {
  const { fetch, reply } = mockProvider(t)
  const draft = '你其实已经决定了。'
  fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: draft } }] }))
  const note = '我把练琴叫演唱会'
  assert.deepEqual(await generateLetterReply({ content: '想学琴', note }), { reply, source: 'ai' })
  assert.equal(fetch.mock.callCount(), 2)
  await generateLetterReply({ content: '第二封' })
  const [first, revised, next] = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages)
  assert.ok(!first[0].content.includes(note))
  assert.ok(first[1].content.includes(note))
  assert.equal(revised[2].content, draft)
  assert.ok(!JSON.stringify(next).includes(note))
})

test('revision failure retains the complete draft without extra attempts', async t => {
  const { fetch } = mockProvider(t)
  const draft = '你问的那句，我答：会。'
  fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: draft } }] }))
  fetch.mock.mockImplementationOnce(async () => { throw new Error('timeout') }, 1)
  assert.deepEqual(await generateLetterReply({ content: '还会吗' }), { reply: draft, source: 'ai' })
  assert.equal(fetch.mock.callCount(), 2)
})

test('a longer budget follows an actual request for detail and survives the one edit', async t => {
  const { fetch } = mockProvider(t)
  fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: '我也想你。' } }] }))
  await generateLetterReply({ content: '我想你了，给我写长一点吧。' })
  await generateLetterReply({ content: '我想你了。' })
  await generateLetterReply({ content: '不用详细展开。' })
  await generateTreeholeReply({ content: '想多说点。' })
  const requests = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body))
  assert.deepEqual(requests.map(item => item.max_tokens), [2000, 2000, 1000, 1000, 1000])
  assert.deepEqual(requests.map(item => item.temperature), [0.68, 0.48, 0.68, 0.68, 0.55])
})

test('revise stock imagery and unsupported inferences but keep imagery from the letter', async t => {
  const { fetch, reply } = mockProvider(t)
  for (const draft of ['楼下今天好像没人在等演唱会。', '说明不是一时冲动。', '今天泡茶时很开心。']) {
    fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: draft } }] }))
    assert.equal((await generateLetterReply({ content: '今天呢？' })).reply, reply)
  }
  assert.equal(fetch.mock.callCount(), 6)
  const tea = '今天泡茶时很开心。'
  fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: tea } }] }))
  assert.equal((await generateLetterReply({ content: '还泡茶吗？' })).reply, tea)
  assert.equal(fetch.mock.callCount(), 7)
})

test('incomplete replies use the backup and never become a saved-looking template', async t => {
  const { fetch, reply } = mockProvider(t)
  const backup = process.env.SILICONFLOW_API_KEY
  process.env.SILICONFLOW_API_KEY = 'backup-test'
  t.after(() => {
    if (backup === undefined) delete process.env.SILICONFLOW_API_KEY
    else process.env.SILICONFLOW_API_KEY = backup
  })
  const truncated = async () => Response.json({ choices: [{ finish_reason: 'length', message: { content: '只写了半句' } }] })
  fetch.mock.mockImplementationOnce(truncated)
  assert.deepEqual(await generateLetterReply({ content: '到了吗' }), { reply, source: 'ai' })
  assert.equal(fetch.mock.callCount(), 2)
  fetch.mock.mockImplementation(truncated)
  assert.equal(await generateLetterReply({ content: '另一封' }), null)
  assert.equal(fetch.mock.callCount(), 4)
})

test('a simple update does not invite invented parallels or follow-up questions', async t => {
  const { fetch, reply } = mockProvider(t)
  for (const draft of ['我后来没换盆。', '我前几天也坐过站。', '那两站你在想什么？', '风大不大。', '我也把椅子转了个方向。']) {
    fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: draft } }] }))
    assert.equal((await generateLetterReply({ content: '就是想跟你说一声。' })).reply, reply)
  }
  assert.equal(fetch.mock.callCount(), 10)
})

test('family cues for future self require that explicit recipient and a mention of parents', async t => {
  const { fetch } = mockProvider(t)
  const content = '爸吃完了我烤的面包。'
  await generateLetterReply({ content: '薄荷冒了两片叶子。', recipient: '十年后的自己' })
  await generateLetterReply({ content, recipient: '十年后的自己' })
  await generateLetterReply({ content })
  const [plant, family, unspecified] = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages[0].content)
  assert.doesNotMatch(plant, /爸|妈|父母/)
  assert.match(family, /沿用来信的称呼/)
  assert.doesNotMatch(unspecified, /你和写信人是同一个人|沿用来信的称呼/)
})

test('custom family recipients speak as the addressee without switching to future self', async t => {
  const { fetch } = mockProvider(t)
  await generateLetterReply({ content: '我学会包饺子了。', recipient: '十年后的外婆' })
  const [system, user] = JSON.parse(fetch.mock.calls[0].arguments[1].body).messages
  assert.match(system.content, /你是被这样称呼的那个人/)
  assert.doesNotMatch(system.content, /你和写信人是同一个人/)
  assert.match(user.content, /^收信人：外婆/)
})

test('a reply can naturally reuse a small detail without naming or reciting its source', async t => {
  const { fetch } = mockProvider(t)
  const reply = '下回请我坐第一排吧。你肯让我听，我可就当真了。'
  fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: reply } }] }))
  const result = await generateLetterReply({
    content: '那首曲子，我今天终于弹完了。', recipient: '十年后的朋友', salutation: '阿禾',
    memory: '想邀请阿禾坐第一排，哪怕只有一首曲子。', memoryOrigin: 'same'
  })
  assert.equal(result.reply, reply)
  assert.equal(fetch.mock.callCount(), 1)
})

test('an attachment copied at length, contact details or source disclosure triggers one clean rewrite', async t => {
  const { fetch, reply } = mockProvider(t)
  const memory = '码头那间小店的木门上贴着画了三只燕子的剪纸。'
  const note = '代号 12345678901，也写在 test-person@example.invalid。'
  for (const draft of [
    '码头那间小店的木门上，贴着画了三只燕子的剪纸。', '电话是 123 4567 8901，到时再打。',
    '还可以写给 test-person@example.invalid。', '你在日记里写过，我愿意等你。'
  ]) {
    fetch.mock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content: draft } }] }))
    assert.equal((await generateLetterReply({ content: '回家了。', recipient: '十年后的朋友', salutation: '阿禾', memory, note })).reply, reply)
    const clean = JSON.parse(fetch.mock.calls.at(-1).arguments[1].body).messages
    assert.deepEqual(clean.map(message => message.role), ['system', 'user'])
    assert.match(clean[1].content, /阿禾[\s\S]*回家了/)
    assert.doesNotMatch(JSON.stringify(clean), /燕子|123|example\.invalid|日记里写过/)
  }
  assert.equal(fetch.mock.callCount(), 8)
})

test('repeated disclosures cannot return a rejected reply or resend attachments to the backup', async t => {
  const { fetch } = mockProvider(t)
  const backup = process.env.SILICONFLOW_API_KEY
  t.after(() => {
    if (backup === undefined) delete process.env.SILICONFLOW_API_KEY
    else process.env.SILICONFLOW_API_KEY = backup
  })
  process.env.SILICONFLOW_API_KEY = 'test-only'
  const memory = '在门口等我的第一排观众是我高中时最好的朋友。'
  fetch.mock.mockImplementation(async () => Response.json({ choices: [{ message: { content: memory } }] }))
  assert.equal(await generateLetterReply({ content: '还记得演出吗？', memory }), null)
  assert.equal(fetch.mock.callCount(), 3)
  for (const call of fetch.mock.calls.slice(1)) assert.ok(!call.arguments[1].body.includes(memory))
})
