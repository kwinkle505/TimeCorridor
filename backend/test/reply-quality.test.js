const { test } = require('node:test')
const assert = require('node:assert/strict')
const { prepareLetter, inspectReply } = require('../services/letterReply')
const { formatReply } = require('../services/letterIdentity')
const { generateLetterReply } = require('../services/ai')

const mother = { recipient: '十年后的父母', salutation: '妈妈', content: '我包的馄饨全散了。' }

test('the fate of a place mentioned in a letter cannot be inferred ten years later', () => {
  const input = { recipient: '十年后的朋友', salutation: '阿禾', content: '老车站旁那家小卖部还卖橘子汽水。' }
  const letter = prepareLetter(input)
  for (const text of [
    '如今那家小卖部早不在了，可我还记得柜台边摆汽水的样子。', '如今那家小卖部早不在了。',
    '可我还记得柜台边摆汽水的样子。', '老车站早就被拆了。', '老车站早就被拆了。你会舍不得吗？'
  ]) assert.equal(inspectReply(text, letter).usable, false, text)
  for (const text of ['要是那家小卖部还开着就好了。', '那家小卖部还开着吗？', '我不知道车站是不是已经拆了。']) {
    assert.equal(inspectReply(text, letter).usable, true, text)
  }
  const closed = prepareLetter({ ...input, content: '那家小卖部已经关门了。' })
  assert.equal(inspectReply('小卖部关门了，真可惜。', closed).usable, true)
})

test('a name in the middle of a reply still belongs to the addressee', () => {
  const friend = prepareLetter({ recipient: '十年后的朋友', salutation: '阿禾', content: '我差点又买了两瓶。' })
  for (const line of ['你路过那儿，手还是先伸向两瓶。阿禾，我别的都不求。', '我还想和你喝一瓶，阿禾。']) {
    assert.equal(inspectReply(line, friend).usable, false)
  }
  for (const line of ['是我，我是阿禾。', '你刚才叫的“阿禾”，我在呢。', '老朋友，我也一样。']) {
    assert.equal(inspectReply(line, friend).usable, true)
  }
})

test('a negated past experience still needs a basis, a present wish does not', () => {
  const letter = prepareLetter({ recipient: '十年后的朋友', content: '我差点买了两瓶橘子汽水。' })
  assert.equal(inspectReply('橘子汽水我后来没再喝过，不是不想，是没人分。', letter).usable, false)
  assert.equal(inspectReply('我现在还想跟你分一瓶橘子汽水。', letter).usable, true)
})

test('short notes can lose a detached counting intro without replacing the original thought', () => {
  const short = prepareLetter({ ...mother, content: '我想你了。' })
  const tail = '我心里也软了一下。要是能回去，我很想听你亲口说。'
  for (const intro of ['看到这三个字，', '这四个字，我读了好几遍。']) {
    assert.equal(inspectReply(intro + tail, short).text, tail)
  }
  const question = prepareLetter({ ...mother, content: '我写了几个字？' })
  assert.equal(inspectReply('看到这三个字，' + tail, question).text, '看到这三个字，' + tail)
  assert.equal(inspectReply('这四个字，我读了好几遍。', short).text, '这四个字，我读了好几遍。')
  assert.equal(inspectReply('看到这三个字，我心里也软了一下。你小时候就爱给妈妈写信。', short).usable, false)
})

test('do not turn a scene seen only in a letter into a fading first-hand memory', () => {
  const input = { recipient: '十年后的哥哥', salutation: '哥', content: '末班车等了我一下。就是想跟你说一声。' }
  const lines = [
    '十年过去，站台和车门的样子我记不太清了，只记得你站在那儿，忽然想起我。',
    '十年过去，我竟有点记不清你坐在琴凳上的样子了，只记得那个错音之后你没停。',
    '十年过去，你当时坐在琴凳上的样子我早想不清了，只记得读到这里心里忽然一紧。',
    '我还记得你站在路边。'
  ]
  for (const line of lines) assert.equal(inspectReply(line, prepareLetter(input)).usable, false)
  assert.equal(inspectReply(lines[2], prepareLetter({ ...input, content: '那天你也在，你看见我站在路边。' })).usable, true)
  assert.equal(inspectReply(lines[2], prepareLetter({ ...input, recipient: '十年后的自己' })).usable, true)
  assert.equal(inspectReply('真想回去看看你坐在琴凳上的样子。', prepareLetter(input)).usable, true)
})

test('telling a story, quoting a question or declining a story does not invite imaginary updates', () => {
  for (const content of [
    '只是想跟你说说今天发生的小事。', '想告诉你今天的一件小事。', '别讲你今天做了什么。',
    '他说你今天会回家。', '你说你今天很忙。', '他问我：“你今天过得怎么样？”',
    '我想跟你讲讲最近的生活。', '别说你的近况了。', '你走了以后，我总在想，您今天过得怎么样？'
  ]) {
    assert.equal(prepareLetter({ ...mother, content }).cues.scene, null, content)
  }
  assert.equal(prepareLetter({ ...mother, content: '今天你不用回家。' }).cues.brief, false)
})

test('a direct invitation to imagine a day or a life leaves room for a scene in the requested time', () => {
  for (const content of ['您今天过得怎么样？', '告诉我一件你今天很开心的事。', '想听你说说你的今天。',
    '想听你说说你今天发生的小事。', '我想知道你今天怎么样。', '你今天都做了些什么？',
    '要是会，讲一件你今天高兴的小事给我听。']) {
    const input = prepareLetter({ ...mother, content })
    assert.equal(input.cues.scene, 'today', content)
    assert.equal(inspectReply('今天我下班路过一家小书店。', input).usable, true)
    assert.equal(inspectReply('我昨天路过一家小书店。', input).usable, false)
  }
  for (const content of ['你最近过得怎么样？', '想听听你的近况。', '请你讲讲十年后的生活。', '讲讲你这几天都在忙什么。']) {
    const input = prepareLetter({ ...mother, content })
    assert.equal(input.cues.scene, 'life', content)
    assert.equal(inspectReply('我昨天路过一家小书店。', input).usable, true)
  }
})

test('a date or an activity alone cannot transfer an experience to the recipient', () => {
  const input = prepareLetter({ ...mother, content: '我上次路过车站，刚好赶上末班车。' })
  for (const text of ['我上次也路过车站。', '我昨天也去过那里。', '我最近也有一件事，拖了很久没做完。',
    '我晚上做饭的时候还想着这事，手上切着菜都觉得踏实了点。', '真想陪你，我今天下班又去了车站。']) {
    assert.equal(inspectReply(text, input).usable, false, text)
  }
  for (const text of ['我真想陪你再走一趟。', '要是我昨天也路过车站就好了。', '我今天也想你了。', '你上次路过车站，幸好赶上了。']) {
    assert.equal(inspectReply(text, input).usable, true, text)
  }
  const known = prepareLetter({ ...mother, content: '你上次路过车站时，有没有想起我？' })
  assert.equal(inspectReply('我上次路过车站时，真的很想你。', known).usable, true)
  const self = prepareLetter({ recipient: '十年后的自己', content: input.content })
  assert.equal(inspectReply('我上次路过车站，幸好赶上了。', self).usable, true)
  const someoneElse = prepareLetter({ recipient: '十年后的自己', content: '她上次路过车站，刚好赶上末班车。' })
  assert.equal(inspectReply('我上次路过车站，幸好赶上了。', someoneElse).usable, false)
})

test('the writer can tell us it was their first attempt without inviting a lecture', () => {
  const reply = '头一回包馄饨有几个不散的。皮一碗馅一碗，给我也来一份。'
  assert.ok(inspectReply(reply, prepareLetter(mother)).issues.length)
  const first = prepareLetter({ ...mother, content: '第一次包馄饨，全散了。' })
  assert.deepEqual(inspectReply(reply, first).issues, [])
})

test('a claimed visit or ride in the past needs evidence even if there is a time cue', async t => {
  const quiet = { recipient: '十年后的哥哥', salutation: '哥', content: '末班车等了我一下。就是想跟你说一声。' }
  const friend = { recipient: '十年后的朋友', salutation: '阿禾', content: '老车站旁那家小卖部还卖橘子汽水。我差点又买了两瓶。' }
  const ride = '那趟末班车，我十年前也等过。'
  const visit = '老车站旁那家小卖部，我上回去，门是关着的。'
  const clean = '第二瓶要是给我的，那我可真舍不得拧开。'
  const fetch = provider(t, [ride, null, visit, clean])
  assert.equal(await generateLetterReply(quiet), null)
  assert.equal((await generateLetterReply(friend)).reply, clean)
  assert.equal(fetch.mock.callCount(), 4)
  for (const index of [1, 3]) assert.doesNotMatch(fetch.mock.calls[index].arguments[1].body, /也等过|门是关着/)
  for (const text of [ride, '十年前，我也等过那趟车。', '我10年前也坐过。']) {
    assert.equal(inspectReply(text, prepareLetter(quiet)).usable, false, text)
  }
  for (const text of ['要是十年前我也等过那趟车就好了。', '我上回没去。', '我回不去十年前，可你还坐在车上。']) {
    assert.equal(inspectReply(text, prepareLetter(quiet)).usable, true, text)
  }
})

test('imagining a recent day never licenses a shared memory or an unsupported prior visit', () => {
  const inspect = (text, content = '') => inspectReply(text, prepareLetter({
    recipient: '十年后的朋友', content: content + '想听听你的近况。'
  })).usable
  assert.equal(inspect('昨天我路过了一家小书店。'), true)
  assert.equal(inspect('十年前我路过那家书店。'), false)
  assert.equal(inspect('昨天我们一起路过那家书店。'), false)
  assert.equal(inspect('我上回去，门还开着。', '你上回去过吗？'), false)
  assert.equal(inspect('我上回去，门还开着。', '你上回去的时候门还开着。'), true)
  assert.equal(inspect('我们上回去过。', '你上回去过那里。'), false)
  assert.equal(inspect('我们上回去过。', '我们上回去过那里。'), true)
})

test('a short expression of affection is not a request for news', async t => {
  const input = { recipient: '十年后的朋友', salutation: '老朋友', content: '我想你了。' }
  const fiction = '我也想你。你问我现在过得好不好，我过得挺好的。'
  const final = '我也想你。早知道这封信能赶上你的今天，我就把这句话写在信封外头了。'
  const fetch = provider(t, [fiction, final, fiction, null])
  assert.equal((await generateLetterReply(input)).reply, final)
  const retry = JSON.parse(fetch.mock.calls[1].arguments[1].body).messages
  assert.match(retry[0].content, /没有提问/)
  assert.doesNotMatch(JSON.stringify(retry), /过得好不好/)
  assert.equal(await generateLetterReply(input), null)
  assert.equal(fetch.mock.callCount(), 4)
})

test('real questions without punctuation and hypothetical dialogue remain possible', () => {
  for (const content of ['你最近怎么样', '过得好不好', '我想知道你现在还好吗', '你今天忙什么']) {
    const letter = prepareLetter({ ...mother, content })
    assert.equal(inspectReply('你问我现在过得好不好，我会说挺好。', letter).usable, true, content)
  }
  assert.equal(inspectReply('要是你问我现在想吃什么，我还真想尝一口。', prepareLetter(mother)).usable, true)
})

test('the sender sharing a first payment never asked the recipient to decide what to buy', () => {
  const sister = prepareLetter({ recipient: '十年后的姐姐', salutation: '姐',
    content: '我拿到第一笔稿费了，四十块。现在就站在蛋糕店门口。' })
  assert.equal(inspectReply('只是你站在店门口问我的时候，我已经走过十年，才读到这封信。', sister).usable, false)
  assert.equal(inspectReply('下次你站在店门口问我的时候，我一定挑个奶油最多的。', sister).usable, true)
  assert.equal(inspectReply('你没问我现在想吃什么，我也得抢着点一块。', sister).usable, true)
})

test('a milestone need not be graded unless the sender asks for a comparison', () => {
  const input = { recipient: '十年后的朋友', content: '我刚弹完了曲子。' }
  const text = '那天琴凳上那一坐，比弹对什么都重要。'
  assert.match(inspectReply(text, prepareLetter(input)).issues.join(''), /评语/)
  assert.deepEqual(inspectReply(text, prepareLetter({ ...input, content: '能坚持弹完和不弹错哪个更重要？' })).issues, [])
})

test('the voice in a street and the voice writing a letter stay distinct', () => {
  const letter = prepareLetter({
    recipient: '十年后的外婆', salutation: '外婆',
    content: '你走了以后，没人喊我小满了。今天有人在巷口喊了一声，我回了头。'
  })
  for (const text of ['巷口那一声，其实是我在心里叫的。', '小满。我这边也刚有人喊了这个名字。', '听见小满，我也回了头。', '有人喊你小满，你应了一声。']) {
    assert.equal(inspectReply(text, letter).usable, false, text)
  }
  for (const text of ['小满。今天这一声，是我在信里特意叫给你听的。', '小满。那一声是我一直想再听的。']) {
    assert.deepEqual(inspectReply(text, letter).issues, [], text)
  }
  const answered = prepareLetter({ recipient: '十年后的外婆', content: '你走了以后，听见有人喊我的名字，我还应了一声。' })
  assert.equal(inspectReply('听说你应了一声，我也想叫叫你。', answered).usable, true)
})

test('a letter alone cannot establish a speaking habit or a former reaction to mistakes', () => {
  const friend = { recipient: '十年后的朋友', salutation: '阿禾' }
  const quiet = '你总是很轻地说这种话。'
  const habit = '你从前弹错一个音就要从头再来。'
  const check = (text, content) => inspectReply(text, prepareLetter({ ...friend, content })).usable
  assert.equal(check(quiet, '我想你了。'), false)
  assert.equal(check(quiet, '我总是很轻地说这句话，你能听到吗？'), true)
  assert.equal(check(habit, '刚才弹错了一个音，我居然没停。'), false)
  assert.equal(check(habit, '我从前弹错就得从头再来。今天没有。'), true)
  assert.equal(check('要是你从前弹错就要停下，这回可不一样。', '今天弹完了。'), true)
})

test('word counting and unrelated scenery are optional edits, weather in the letter is welcome', () => {
  const short = prepareLetter({ ...mother, content: '想你了。' })
  const result = inspectReply('这三个字来得真慢。我这边的窗外也下起了雪。', short)
  assert.equal(result.usable, true)
  assert.match(result.issues.join(''), /几个字/)
  assert.match(result.issues.join(''), /天气/)
  const snowy = prepareLetter({ ...mother, content: '窗外下雪了。' })
  assert.deepEqual(inspectReply('你窗外的雪，我要是也能看一眼就好了。', snowy).issues, [])
})

test('a wish to try something is different from claiming to have already tried it', () => {
  const letter = prepareLetter(mother)
  assert.equal(inspectReply('我替你尝过了，馅儿正好。', letter).usable, false)
  assert.equal(inspectReply('我真想替你尝尝，皮和馅儿都给我留点。', letter).usable, true)
  const prior = prepareLetter({ ...mother, content: '上次你替我尝过了，觉得味道怎么样？' })
  assert.equal(inspectReply('那回我替你尝过了，挺好的。', prior).usable, true)
})

test('a clean retry cannot revive a promise inferred from a diary', async t => {
  const input = { ...mother, memoryOrigin: 'journal', memory: '希望妈妈能尝尝我的手艺。' }
  const fetch = provider(t, ['你答应过我，要给我留一份。', '我们说好了的，要给我留一碗。'])
  assert.equal(await generateLetterReply(input), null)
  assert.equal(fetch.mock.callCount(), 2)
})

test('a discarded attachment cannot establish facts for a rewrite or backup', async t => {
  const note = '小时候我常和外婆去车站。'
  const final = '等你下次回来，我也想去车站接你。'
  const fetch = provider(t, ['妈妈，我也想你。', '你小时候跟外婆一起去车站。', final], true)
  assert.equal((await generateLetterReply({ ...mother, note })).reply, final)
  assert.equal(fetch.mock.callCount(), 3)
  for (const call of fetch.mock.calls.slice(1)) assert.doesNotMatch(call.arguments[1].body, /外婆/)
})

test('a good response to a small milestone does not need a made-up comparison', async t => {
  const draft = '你以前一错就整个人僵在那儿，这回手没断，说明你心里那根弦松了。'
  const final = '我想听你再弹一次。哪怕你弹错了，也让我听到最后一个音。'
  const fetch = provider(t, [draft, final])
  const input = { recipient: '十年后的朋友', salutation: '阿禾', content: '中间有个地方弹错了，我居然没停。' }
  assert.equal((await generateLetterReply(input)).reply, final)
  assert.doesNotMatch(fetch.mock.calls[1].arguments[1].body, /僵在那儿/)
  assert.ok(inspectReply('这比从头到尾一个音不错还难。', prepareLetter(input)).issues.length)
})

test('an invented update is not a fallback when the rewrite times out', async t => {
  const fetch = provider(t, ['我晚上做饭的时候还在想这件事。', null])
  assert.equal(await generateLetterReply(mother), null)
  assert.equal(fetch.mock.callCount(), 2)
})

test('a rejected diary cannot be replaced with the same ungrounded habit in the recipient’s voice', async t => {
  const input = { recipient: '十年后的朋友', salutation: '阿禾', content: '弹错了一个音，我居然没停。',
    memory: '第一排的位子留给阿禾。', memoryOrigin: 'journal' }
  const habit = '我以前一错手就僵在那儿，非得重来一遍才甘心。'
  const fetch = provider(t, ['我想起你日记里写过的一句话。', habit])
  assert.equal(await generateLetterReply(input), null)
  assert.equal(fetch.mock.callCount(), 2)
  const update = '我这边最近也翻出搁置好久的东西，打算慢慢捡起来。'
  assert.equal(inspectReply(update, prepareLetter(input)).usable, false)
  const known = prepareLetter({ ...input, content: '我以前一弹错就要从头来。' })
  assert.equal(inspectReply(habit, known).usable, false)
  assert.equal(inspectReply('你以前一弹错就要从头来。', known).usable, true)
})

test('a fresh reply preserves the invitation and the addressee without the rejected diary or draft', async t => {
  const final = '今天我下班路过一扇窗，听见有人弹琴。弹到那个地方的时候，我也跟着屏住了气。'
  const fetch = provider(t, ['我想起你日记里写过的一句话。', final])
  const result = await generateLetterReply({
    recipient: '十年后的朋友', salutation: '阿禾', content: '我练到这里老是错。讲一件你今天的小事吧。',
    memory: '第一排的位子一定给阿禾。', memoryOrigin: 'journal'
  })
  assert.equal(result.reply, final)
  const [first, retry] = fetch.mock.calls.map(call => JSON.parse(call.arguments[1].body).messages)
  assert.equal(retry.length, 2)
  assert.match(retry[0].content, /朋友/)
  assert.match(retry[0].content, /对方特意问今天/)
  assert.ok(!retry[0].content.includes(first[0].content))
  assert.doesNotMatch(JSON.stringify(retry), /第一排|日记里写过/)
  assert.match(retry[1].content, /阿禾[\s\S]*我练到这里/)
})

test('a final rewrite can lose one freestanding invented aside and keep only verified original sentences', async t => {
  const response = '听到你说没停，我心里一下子松了。'
  const aside = '以前你总是一错就从头再来，这次能接着往下走，比弹对整首还让我高兴。'
  const wish = '哪天弹给我听听吧，错的那个地方我也想听。'
  const raw = response + aside + wish
  const input = { recipient: '十年后的朋友', salutation: '阿禾', content: '弹错了一个音，我居然没停。',
    memory: '第一排的位子留给阿禾。', memoryOrigin: 'journal' }
  const fetch = provider(t, ['我想起你日记里写过的一句话。', raw])
  assert.equal(inspectReply(raw, prepareLetter(input)).usable, false)
  assert.equal((await generateLetterReply(input)).reply, response + wish)
  assert.equal(fetch.mock.callCount(), 2)
  const clean = prepareLetter({ ...input, memory: undefined, memoryOrigin: undefined })
  const check = (text, letter = clean) => inspectReply(text, letter, prepareLetter(input), true).usable
  assert.equal(check(raw, prepareLetter({ ...input, content: '你觉得我进步了吗？' })), false)
  for (const candidate of [aside + wish, response + aside, response + aside + '所以我很高兴。',
    response + aside + '\n' + wish, response + aside + wish + aside, response + aside + '我想起你日记里写过的话。',
    response + aside + '我想陪你外婆去听。', '阿禾，太好了。' + aside + wish]) {
    assert.equal(check(candidate), false, candidate)
  }
})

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
  const supported = prepareLetter({ ...mother, memoryOrigin: 'same', memory: '小时候我和外婆包馄饨。' })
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
  assert.doesNotMatch(JSON.stringify(diary.messages), /第一排|位子|写信人的日记/)
  assert.equal(inspectReply('第一排有我的位置吗？我想听你弹。', diary).usable, false)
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

test('advice is invited by a real request, not by sharing an observation or a mishap', () => {
  const tip = '下回包的时候，把皮边上抹点水，捏紧些。'
  for (const text of [tip, '趁早多站一会儿。', '你应该再试一次。', '下次记得把火关小点。', '下回包的时候，边上蘸点水，捏紧些，别贪快。']) {
    const result = inspectReply(text, prepareLetter(mother))
    assert.equal(result.usable, true)
    assert.match(result.issues.join(''), /没有征求建议/, text)
  }
  const asked = prepareLetter({ ...mother, content: '馄饨散了，怎么才能包好？' })
  assert.deepEqual(inspectReply(tip, asked).issues, [])
  const declined = prepareLetter({ ...mother, content: '不用给建议，听我说说就好。' })
  assert.match(inspectReply(tip, declined).issues.join(''), /没有征求建议/)
  for (const text of ['下次给我留两个吧。', '我记得那碗馄饨的味道。']) {
    assert.deepEqual(inspectReply(text, prepareLetter(mother)).issues, [], text)
  }
  const quiet = prepareLetter({ recipient: '十年后的哥哥', content: '那趟末班车等了我一下。' })
  assert.deepEqual(inspectReply('你写“等了我一下”，这几个字我看了好几遍。', quiet).issues, [])
  assert.match(inspectReply('就四个字，却像把心里的话都放出来了。', quiet).issues.join(''), /几个字/)
})

test('a future partner can express uncertainty but cannot defer to a second future self', () => {
  const partner = prepareLetter({ recipient: '十年后的爱人', content: '你说我们后来还在一起吗？' })
  assert.equal(inspectReply('我不该替十年后的自己答。', partner).usable, false)
  assert.equal(inspectReply('我不敢许诺以后，但我想和你一块儿吃晚饭。', partner).usable, true)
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
  for (const text of ['螺丝刀我收好了。', '那台旧收音机到时候咱们试试，螺丝刀也带来。',
    '小禾，螺丝刀还在你抽屉里，别等哪天翻出来，才想起说好的事。', '小禾，这次赶上就好。', '把螺丝刀借给我吧。']) {
    assert.equal(inspectReply(text, letter).omitAttachments, true)
  }
  const mentions = prepareLetter({ ...input, content: '哥，我想找把螺丝刀，拆开那台旧收音机。' })
  assert.equal(inspectReply('螺丝刀你拿稳了，我想跟你一块儿修那台旧收音机。', mentions).usable, true)
})

test('private text from an unrelated letter, diary or unverified origin never goes to either provider', async t => {
  const leaked = '小禾，螺丝刀还在你抽屉里，别等哪天翻出来，才想起说好的事。'
  const clean = '幸好这趟车等了你。你在路上，我心里也能松快一点了。'
  const origins = ['other', 'journal', undefined]
  const fetch = provider(t, origins.flatMap(() => [leaked, leaked, clean]), true)
  for (const memoryOrigin of origins) {
    const input = { recipient: '十年后的哥哥', salutation: '哥', content: '我赶上了末班车。',
      memory: '小禾，说好了一起修那台旧收音机，你可别忘了带螺丝刀。', memoryOrigin }
    assert.equal((await generateLetterReply(input)).reply, clean)
    assert.doesNotMatch(prepareLetter(input).context, /小禾|收音机|螺丝刀/)
  }
  assert.equal(fetch.mock.callCount(), 9)
  for (const call of fetch.mock.calls) assert.doesNotMatch(call.arguments[1].body, /小禾|收音机|螺丝刀|抽屉/)
})

test('an addressee does not narrate a private journal as shared history, while the explicit future self can remember it', () => {
  const input = { recipient: '十年后的朋友', salutation: '阿禾', memoryOrigin: 'journal',
    memory: '曲子才练到第八小节。哪天能弹完，第一排的位子一定给阿禾。',
    content: '那首曲子我从头弹到尾了。' }
  const draft = '那第八小节总算过去了。我有点想坐到第一排，听你再弹一次。'
  assert.equal(inspectReply(draft, prepareLetter(input)).omitAttachments, true)
  const attribution = '哪天你愿意，我想坐在你说的那个位子上，从头到尾听一遍。'
  assert.equal(inspectReply(attribution, prepareLetter(input)).omitAttachments, true)
  const offered = prepareLetter({ ...input, content: '我给你留了个位子，来听我弹吗？' })
  assert.equal(inspectReply(attribution, offered).usable, true)
  const self = prepareLetter({ ...input, recipient: '十年后的自己', salutation: '我' })
  assert.match(self.messages[0].content, /当年你写的日记/)
  assert.equal(inspectReply('我记得那第八小节。你终于弹完了。', self).usable, true)
})
