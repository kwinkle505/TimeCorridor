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
  assert.match(system.content, /有个认真在问的问题，就早点答/)
  assert.match(system.content, /只写一个场景/)
  assert.match(system.content, /省掉开场评语、逐条复述和励志金句/)
  assert.match(system.content, /成败、关系走向、病痛和生死都留白/)
  assert.ok(!system.content.includes(content))
  assert.match(user.content, /想把憋着的话说出来、想弄清楚自己在意什么/)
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
  await generateLetterReply({ content: '回家了', memory })
  await generateLetterReply({ content: '第二封' })
  const [first, next] = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages)
  assert.ok(first[1].content.includes(memory))
  assert.ok(!first[0].content.includes(memory))
  assert.ok(!JSON.stringify(next).includes(memory))
})

test('tone is scoped to the current letter and unknown values are ignored', async t => {
  const { fetch } = mockProvider(t)
  for (const tone of ['quiet', 'playful', 'direct', 'unknown-tone']) {
    await generateLetterReply({ content: '今天有点累。', tone })
  }
  const rules = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages[0].content)
  assert.match(rules[0], /陪一会儿/)
  assert.match(rules[1], /幽默/)
  assert.match(rules[2], /坦率/)
  assert.doesNotMatch(rules[3], /unknown-tone|陪一会儿/)
})

test('an offline letter is explicitly marked as a template', async t => {
  mockProvider(t)
  const backup = process.env.SILICONFLOW_API_KEY
  t.after(() => {
    if (backup === undefined) delete process.env.SILICONFLOW_API_KEY
    else process.env.SILICONFLOW_API_KEY = backup
  })
  delete process.env.DEEPSEEK_API_KEY
  delete process.env.SILICONFLOW_API_KEY
  const result = await generateLetterReply({ content: '今天有点累。' })
  assert.equal(result.source, 'template')
  assert.ok(result.reply)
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

test('only approved style labels reach the self reply for this letter', async t => {
  const { fetch } = mockProvider(t)
  const style = ['short', 'evil-command', 'short', 'lines', 'laugh', 'pause']
  await generateLetterReply({ content: '写完了', style })
  await generateLetterReply({ content: '写完了', recipient: '十年后的朋友', style })
  await generateLetterReply({ content: '下一封' })
  const [first, friend, next] = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages[0].content)
  assert.match(first, /多用短句.*喜欢换行.*哈哈/)
  assert.doesNotMatch(first, /evil-command|省略号/)
  assert.doesNotMatch(friend + next, /多用短句/)
})
