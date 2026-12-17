const { test } = require('node:test')
const assert = require('node:assert/strict')
const { prepareLetter, inspectReply, freshReplyMessages } = require('../services/letterReply')
const { formatReply } = require('../services/letterIdentity')
const { generateLetterReply } = require('../services/ai')

const piano = {
  recipient: '十年后的朋友', salutation: '阿禾',
  content: '阿禾，今天我把那首曲子从头弹到尾了。中间弹错了一个音，我居然没停。',
  sentAt: new Date(2026, 11, 14, 23, 59, 59)
}
const reply = '你现在是不是还坐在琴凳上？隔了十年，我最想听的偏偏是你刚刚弹错的那一遍。要是还没合上琴盖，再弹一次吧。这次就当我坐在旁边。'

function mockReplies(t, ...drafts) {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: drafts.shift() } }]
  }))
  const previous = { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY, SILICONFLOW_API_KEY: process.env.SILICONFLOW_API_KEY }
  process.env.DEEPSEEK_API_KEY = 'test'
  delete process.env.SILICONFLOW_API_KEY
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value == null) delete process.env[key]
      else process.env[key] = value
    }
  })
  return () => globalThis.fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages)
}

test('every addressee writes from the future to the original day, including clean retries', () => {
  for (const [name, salutation] of [['朋友', '阿禾'], ['父母', '妈妈'], ['自己', '我'], ['爱人', '亲爱的'], ['林老师', '林老师']]) {
    const input = { ...piano, recipient: '十年后的' + name, salutation, content: '我今天终于弹完了。', note: '私密背景' }
    const letter = prepareLetter(input)
    const retry = freshReplyMessages(letter.withoutAttachments(), ['重新写一封。'])
    for (const messages of [letter.messages, retry]) {
      assert.match(messages[0].content, /回信人（我）在2036年12月14日落笔.*寄回2026年12月14日/)
      assert.match(messages[0].content, /只有我走过了十年/)
      assert.equal(messages[0].content.includes('你从来信中得知这件事'), name !== '自己')
      assert.doesNotMatch(messages[0].content, /点一次十年|现在才读到|还来得及/)
      assert.doesNotMatch(messages[0].content, /刚在你面前|孩子刚跟你说完|只聊眼前/)
      assert.ok(messages[1].content.endsWith(input.content))
    }
    assert.doesNotMatch(JSON.stringify(retry), /私密背景/)
    assert.equal(letter.identity.name, name === '父母' ? '妈妈' : name)
  }
})

test('a letter can reach the writer just in time without a literal decade or an extra edit', async t => {
  const natural = '琴盖合上了吗？\n\n我在想，要是这封回信能再快一点，说不定还能赶上你从琴凳上站起来的那一刻。\n\n那时候，你就有掌声了。'
  const calls = mockReplies(t, natural)
  assert.deepEqual(inspectReply(natural, prepareLetter(piano)).issues, [])
  assert.equal((await generateLetterReply(piano)).reply, natural)
  assert.equal(calls().length, 1)
})

test('a witness has to be in the letter, a wish to be there needs no evidence', async t => {
  const draft = '那天我就站在门口，看着你把曲子弹完。'
  const letter = prepareLetter(piano)
  for (const bad of [draft, '我当时就在台下，听着你弹完。', '我亲眼看见你转身走出琴房。']) {
    assert.equal(inspectReply(bad, letter).usable, false, bad)
  }
  for (const line of ['要是我能坐在你旁边，我大概会偷偷把那一段录下来。', '如果那天我就站在门口，看着你把曲子弹完，我会鼓掌的。',
    '如今想想，我倒有点舍不得你刚才弹错的那个音。']) assert.equal(inspectReply(line, letter).usable, true, line)
  for (const intro of ['你那天没来。', '你当时也在吗？', '要是你那天也在就好了。']) {
    assert.equal(inspectReply(draft, prepareLetter({ ...piano, content: intro + piano.content })).usable, false)
  }
  for (const extra of [{ content: '你那天站在门口看着我把曲子弹完。' }, { note: '你当时就在门口。' }, { memory: '你那天站在门口。', memoryOrigin: 'same' }]) {
    assert.equal(inspectReply(draft, prepareLetter({ ...piano, ...extra })).usable, true)
  }
  const calls = mockReplies(t, draft, reply)
  assert.equal((await generateLetterReply(piano)).reply, reply)
  assert.equal(calls().length, 2)
  assert.doesNotMatch(JSON.stringify(calls()[1]), /站在门口/)
})

test('the prompt and the final signature share a leap-day-safe clock', () => {
  const sentAt = new Date(2024, 1, 29, 23, 59, 59)
  const letter = prepareLetter({ ...piano, sentAt })
  assert.deepEqual(letter.dates, { sent: '2024年2月29日', replied: '2034年2月28日' })
  assert.ok(formatReply(reply, letter.identity.signer, sentAt).endsWith('于' + letter.dates.replied))
  assert.deepEqual(letter.withoutAttachments().dates, letter.dates)
})

test('the reader has just finished playing, not lived another decade', () => {
  const letter = prepareLetter(piano)
  for (const text of [reply, '十年后的我，最想听你刚刚弹错的那一遍。', '我多想把这封信塞进你还没合上的琴谱里。往后的曲子，你还有那么多首可以慢慢挑。',
    '等你收到这封信时，琴盖还没合上吧？你刚才弹的那一遍，已经是我这边十年前的事了。']) {
    assert.deepEqual(inspectReply(text, letter).issues, [], text)
  }
  for (const text of ['十年后的你，你好。', '十年过去了，你现在还记得吗？', '隔了十年，你兴许早就忘了。', '十年过去了，你现在还弹琴吗？',
    '等你收到这封回信时，已经过去十年了。', '我从2026年寄给2036年的你。', '你那边已经是2036年了。']) {
    assert.equal(inspectReply(text, letter).usable, false, text)
  }
  assert.ok(inspectReply('不知道你现在还弹不弹琴。', letter).issues.length)
  assert.deepEqual(inspectReply('你现在还疼不疼？要是这封信能赶在你拆掉纱布前到就好了。', prepareLetter({ ...piano, content: '今天手受伤了。' })).issues, [])
  assert.equal(inspectReply('那十年你过得好吗？', prepareLetter({ ...piano, content: '我们已经十年没见了。' })).usable, true)
})

test('a familiar voice can suggest time passing without spelling out the decade', () => {
  const letter = prepareLetter(piano)
  const plain = '你在琴凳上坐了好久吧，起身时腿会有点麻，待会儿站起来慢一点。要是能陪你坐一会儿，我只想在旁边听，不打断。'
  const dated = '真想赶在你把琴盖合上前把这封信塞进去。你刚刚弹完的那一遍，我这边再也回不去了，一想到你还坐在那里就有点羡慕。'
  assert.ok(inspectReply(plain, letter).issues.some(issue => issue.includes('十年之隔')))
  assert.deepEqual(inspectReply(dated, letter).issues, [])
})

test('the journey of a letter is not a substitute for a personal response', async t => {
  const letter = prepareLetter(piano)
  for (const text of [
    '十年后我才读到这封信。', '我隔了十年才读到你的信。', '你的信走了整整十年才到我手上。',
    '这封信在路上走了十年。', '过了10年，我终于收到了你写的信。'
  ]) {
    const result = inspectReply(text, letter)
    assert.ok(result.usable)
    assert.match(result.issues.join(''), /投递过程/, text)
  }
  assert.match(inspectReply('你现在还来得及，什么都来得及。', letter).issues.join(''), /来得及/)
  assert.deepEqual(inspectReply('要是还来得及，我想把掌声送到你起身之前。', letter).issues, [])
  const question = prepareLetter({ ...piano, content: '你什么时候收到这封信？' })
  assert.deepEqual(inspectReply('十年后我才收到你的信。', question).issues, [])
  const calls = mockReplies(t, '我隔了十年才读到这封信。', reply)
  assert.equal((await generateLetterReply(piano)).reply, reply)
  assert.equal(calls().length, 2)
})

test('a reversed letter is discarded and regenerated without showing the mistaken timeline or private information', async t => {
  const wrong = '等你读到这封回信时，已经过去十年了。'
  const calls = mockReplies(t, wrong, reply)
  const result = await generateLetterReply({ ...piano, memory: '第八小节', memoryOrigin: 'same' })
  assert.equal(result.reply, reply)
  const [first, retry] = calls()
  assert.match(first[1].content, /第八小节/)
  assert.doesNotMatch(JSON.stringify(retry), /第八小节|等你读到这封回信/)
  assert.match(retry[1].content, /回邮地址：2026年12月14日/)
  assert.match(retry[0].content, /2036年12月14日/)
  assert.equal(calls().length, 2)
})

test('a face-to-face suggestion can be polished once without requiring a stock opening', async t => {
  const calls = mockReplies(t, '听到你说没停，我心里一下子松了。哪天弹给我听听吧，错的那个地方我也想听。', reply)
  assert.equal((await generateLetterReply(piano)).reply, reply)
  assert.match(calls()[1].at(-1).content, /十年后回望/)
  assert.equal(calls().length, 2)
})

test('a wrong-way rewrite cannot displace a valid draft or be delivered on its own', async t => {
  const first = '我也想你。'
  const wrong = '你读到这封回信时已经是十年后了。'
  mockReplies(t, first, wrong, wrong, wrong)
  assert.equal((await generateLetterReply({ ...piano, content: '我想你了。' })).reply, first)
  assert.equal(await generateLetterReply(piano), null)
})

test('a single time cue or an implied distance is enough, while an invented longer interval is rejected', () => {
  const letter = prepareLetter(piano)
  assert.deepEqual(inspectReply('我这边早就回不去那一刻了，你的今天还没过完。真想赶上最后那几个音。', letter).issues, [])
  for (const text of ['隔了十年，我还是想听十年前的这一遍。', '隔了10年，我才知道你十年前弹的是什么。']) {
    const result = inspectReply(text, letter)
    assert.equal(result.usable, true)
    assert.match(result.issues.join(''), /年数/)
  }
  assert.equal(inspectReply('隔了几十年，我才知道你弹完了。', letter).usable, false)
  const earlier = prepareLetter({ ...piano, content: '我们已经几十年没见过面。' })
  assert.equal(inspectReply('隔了几十年，你肯写信来，我很高兴。', earlier).usable, true)
})

test('a whole paragraph in the wrong register gets one independent reading and retains a usable fallback', async t => {
  const draft = '你在琴凳上坐了好久吧，起身时腿会有点麻，待会儿站起来慢一点。要是能陪你坐一会儿，我只想在旁边听，不打断。'
  const calls = mockReplies(t, draft, reply, draft, '你读到这封回信时已经是十年后了。')
  assert.equal((await generateLetterReply(piano)).reply, reply)
  const rewrite = calls()[1]
  assert.deepEqual(rewrite.map(message => message.role), ['system', 'user'])
  assert.match(rewrite[0].content, /十年之隔/)
  assert.ok(rewrite[1].content.endsWith('中间弹错了一个音，我居然没停。'))
  assert.doesNotMatch(JSON.stringify(rewrite), /腿会有点麻/)
  assert.equal((await generateLetterReply(piano)).reply, draft)
  assert.equal(calls().length, 4)
})

test('an invented habit split at a comma is not carried into the rewrite', async t => {
  const draft = '“没停”这两个字，我读了两遍。从前你弹错一个音，手就悬在琴键上不动了。读到这句时我才意识到，这封信在路上走了十年。要是能回到你坐在琴凳上那一刻，我大概什么都不说，只在旁边听你弹完。'
  const revised = '你先别急着从琴凳上起来。我在十年后才知道你弹完了，急着写这封信，就想赶在你起身以前，给你鼓个掌。'
  const calls = mockReplies(t, draft, revised)
  assert.equal((await generateLetterReply(piano)).reply, revised)
  assert.equal(calls().length, 2)
  assert.doesNotMatch(JSON.stringify(calls()[1]), /悬在琴键/)
  const grounded = prepareLetter({ ...piano, content: '我以前弹错了，手就悬在那里。' + piano.content })
  assert.equal(inspectReply(draft, grounded).usable, true)
  assert.equal(inspectReply('假如从前你弹错一个音，手就停了，这回会多意外啊。', prepareLetter(piano)).usable, true)
})
