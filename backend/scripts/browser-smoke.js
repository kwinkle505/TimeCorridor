const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { readFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright')
const { isolatedApp } = require('./isolated-app')

const modelCalls = []
function model({ messages }) {
  modelCalls.push(messages)
  return '你现在是不是还坐在琴凳上？隔了十年，我最想听的偏偏是你刚刚弹错的那一遍。要是还没合上琴盖，再弹一次吧。这次就当我坐在旁边。'
}
const random = () => randomBytes(9).toString('hex')
const shots = process.env.SMOKE_SHOTS
const desktop = { width: 1366, height: 900 }
const mobile = { width: 390, height: 844 }
const byButton = (scope, name) => scope.getByRole('button', { name, exact: true }).first()
const press = (scope, name) => byButton(scope, name).click()
const go = async (page, base, path) => {
  await page.goto(base + path)
  await page.locator('#app main > *').first().waitFor()
}
async function inspect(page, name) {
  if (shots) {
    await page.locator('.el-message:visible').first().waitFor({ state: 'hidden' })
    if (!await page.getByRole('dialog').count()) await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  }
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  assert.ok(overflow <= 1, name + ' 横向溢出 ' + overflow)
  if (shots) {
    mkdirSync(shots, { recursive: true })
    const fullPage = !await page.getByRole('dialog').count()
    await page.screenshot({ path: join(shots, name + '.png'), animations: 'disabled', fullPage })
  }
}

async function login(page, base, user, destination = '/') {
  await page.goto(base + '/login?redirect=' + encodeURIComponent(destination))
  await page.getByPlaceholder('请输入用户名').first().fill(user.username)
  await page.getByPlaceholder('请输入密码').first().fill(user.password)
  await page.locator('.submit-btn').first().click()
  await page.waitForURL(base + destination)
}

async function writing(page, base, db, uid) {
  const compose = page.locator('.stationery textarea')
  const total = async () => (await db.get('SELECT COUNT(*) AS count FROM letters WHERE user_id=?', [uid])).count
  const start = await total()
  await press(page, '朋友')
  await page.locator('.salutation input').fill('阿禾')
  const warning = '我动了轻生的念头。'
  await compose.fill(warning)
  await press(page, '寄出这封信')
  await page.locator('.support').waitFor()
  assert.equal(await page.locator('.resume-private').count(), 0)
  assert.ok(await page.locator('.support a[href^="tel:"]').count() > 0)
  assert.equal(await total(), start)
  assert.equal(modelCalls.length, 0)
  await press(page, '回到信纸')
  assert.equal(await compose.inputValue(), warning)
  await page.setViewportSize(mobile)
  await compose.fill('突然觉得活着好累……')
  await press(page, '寄出这封信')
  await page.locator('.resume-private').waitFor()
  assert.equal(modelCalls.length, 0)
  await inspect(page, 'support')
  await press(page, '我现在安全，继续私密寄信')
  await page.locator('.paper-actions').waitFor()
  assert.equal(await total(), start + 1)
  assert.ok(modelCalls.length > 0)
  const calls = modelCalls.length
  await go(page, base, '/treehole')
  const input = page.locator('.composer textarea')
  await input.fill('突然觉得活着好累……')
  await press(page, '发送')
  await page.locator('.support').waitFor()
  await page.locator('.composer textarea:not([readonly])').waitFor()
  await press(page, '收起')
  await input.fill('有。')
  await press(page, '发送')
  await page.locator('.support').getByText(/谢谢你/).waitFor()
  await page.locator('.composer textarea:not([readonly])').waitFor()
  await page.reload()
  await page.locator('.bubble').filter({ hasText: '即时帮助 · 本站提示' }).nth(1).waitFor()
  assert.equal(modelCalls.length, calls)
  await inspect(page, 'treehole')
  console.log('PASS 写信草稿、分级帮助、私密继续、树洞追问与刷新，没有外发风险原文')

  await page.setViewportSize(desktop)
  await go(page, base, '/write')
  await press(page, '朋友')
  await page.locator('.salutation input').fill('阿禾')
  await compose.fill('刚才曲子终于弹完了。我还在琴凳上。')
  await page.locator('details.extras summary').click()
  await press(page, '附上一段回忆')
  await press(page, '翻看旧信和日记')
  const matching = page.locator('button.event').filter({ hasText: '旧书' })
  const other = page.locator('button.event').filter({ hasText: '栀子' })
  await matching.waitFor()
  assert.ok(await other.isDisabled())
  await matching.click()
  await press(page, '寄出前确认')
  await page.getByText(/以后分享到故事墙时/).waitFor()
  await press(page, '寄出这封信')
  await page.locator('.paper-actions').waitFor()
  assert.ok(modelCalls.length > calls)
  assert.ok(!JSON.stringify(modelCalls).includes('栀子'))
  const imageReady = page.waitForEvent('download')
  await press(page, '保存图片')
  const png = readFileSync(await (await imageReady).path())
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  assert.ok(png.length > 3000)
  await press(page, '分享到故事墙')
  const preview = page.locator('.publish-check')
  await preview.waitFor()
  assert.match(await preview.innerText(), /只公开原信/)
  assert.doesNotMatch(await preview.innerText(), /我最想听/)
  await press(page, '确认公开')
  await page.getByText(/已存入信箱 · 仅原信公开/).waitFor()
  const list = await (await page.request.get(base + '/api/letters/public')).json()
  const shared = list.data.list.find(item => item.content.includes('刚才曲子'))
  assert.equal(shared.reply, '')
  assert.equal(shared.reply_source, null)
  assert.ok((await db.get('SELECT reply FROM letters WHERE id=?', [shared.id])).reply)
  await inspect(page, 'private-reply')
  console.log('PASS 附件收信人限制、自动回信、分享仅公开原信')
}

async function records(page, base, db, uid) {
  await db.run("INSERT INTO letters(user_id,recipient,salutation,content,deliver_on) VALUES(?,'十年后的朋友','阿禾','海边的风车还在。','2020-05-10')", [uid])
  await go(page, base, '/inbox')
  await press(page, '查看信封')
  await page.locator('.letter-entry').filter({ hasText: '待拆封' }).first().click()
  await byButton(page, '拆开这封信').waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), /海边的风车还在/)
  await press(page, '拆开这封信')
  await page.getByText('海边的风车还在。', { exact: true }).first().waitFor()
  assert.equal((await db.get('SELECT COUNT(*) n FROM letters WHERE user_id=? AND read_at IS NOT NULL', [uid])).n, 1)
  await go(page, base, '/journal')
  await press(page, '写今天的日记')
  const editor = page.locator('.journal-editor')
  await editor.getByText('平静', { exact: true }).click()
  await editor.locator('textarea').fill('今天听见树叶响。')
  await press(editor, '保存日记')
  await editor.waitFor({ state: 'hidden' })
  await page.reload()
  await press(page, '写今天的日记')
  await editor.waitFor()
  assert.equal(await editor.locator('textarea').inputValue(), '今天听见树叶响。')
  await go(page, base, '/review')
  await press(page, '制作年度纪念卡')
  await page.locator('img.postcard').waitFor()
  await page.setViewportSize({ width: 320, height: 720 })
  for (const route of ['timeline', 'stories', 'quote', 'capsule', 'gallery', 'challenge', 'badges', 'about', 'profile']) {
    await go(page, base, '/' + route)
    await page.waitForURL(base + '/' + route)
    await inspect(page, 'narrow-' + route)
  }
  await page.setViewportSize(desktop)
  console.log('PASS 回信图片、到期拆信、日记刷新、年度纪念卡及窄屏页面')
}

async function moderation(page, adminPage, base, moderator) {
  await go(page, base, '/admin')
  await page.waitForURL(base + '/')
  await login(adminPage, base, moderator, '/admin')
  await adminPage.getByRole('tab', { name: '留言与胶囊' }).click()
  const review = adminPage.locator('.review')
  await review.getByText('测试留言').waitFor()
  await inspect(adminPage, 'review')
  await press(review, '查看审核')
  const dialog = adminPage.getByRole('dialog', { name: '审核匿名留言' })
  await dialog.getByPlaceholder('填写下架原因').fill('测试下架说明')
  await press(dialog, '下架公开展示')
  await dialog.waitFor({ state: 'hidden' })
  await press(review, '公开胶囊')
  await press(review, '查看审核')
  const capsule = adminPage.getByRole('dialog', { name: '审核公开胶囊' })
  await capsule.getByText(/尚未到开启日/).waitFor()
  assert.doesNotMatch(await capsule.innerText(), /未开封内容/)
  await press(capsule, '关闭')
  await press(review, '下架记录')
  await review.getByText('测试下架说明').waitFor()
  await adminPage.setViewportSize(mobile)
  await inspect(adminPage, 'review-mobile')
  await go(page, base, '/wall')
  await press(page, '我的存档')
  const archive = page.getByRole('dialog', { name: '我的存档' })
  await archive.getByText(/测试下架说明/).waitFor()
  await inspect(page, 'archive')
  await page.keyboard.press('Escape')
  console.log('PASS 管理权限、留言下架、未开胶囊保护、记录与作者存档')
}

async function profile(page, base, user, db) {
  await go(page, base, '/profile')
  await press(page, '修改昵称')
  await page.locator('#account-name').fill('晚潮')
  await press(page, '保存昵称')
  await page.locator('.account .name', { hasText: '晚潮' }).waitFor()
  await page.reload()
  await page.locator('.account .name', { hasText: '晚潮' }).waitFor()
  await inspect(page, 'profile')
  await page.setViewportSize(mobile)
  await inspect(page, 'profile-mobile')
  const fileReady = page.waitForEvent('download')
  await press(page, '导出账号数据')
  const download = await fileReady
  const buffer = readFileSync(await download.path())
  const exported = JSON.parse(buffer.toString('utf8'))
  assert.equal(exported.profile.nickname, '晚潮')
  assert.ok(!('password_hash' in exported.profile))
  assert.equal(exported.capsules[0].items, null)
  const total = async () => (await db.get('SELECT COUNT(*) AS count FROM letters WHERE user_id=?', [user.id])).count
  const before = await total()
  assert.ok(before >= 3)
  await press(page, '清空账号内容')
  const prompt = page.locator('.el-message-box')
  await prompt.locator('input[type=password]').fill(user.password)
  const cleared = page.waitForResponse(r => r.url() === base + '/api/user/data' && r.request().method() === 'DELETE')
  await press(prompt, '永久清空')
  assert.ok((await cleared).ok())
  assert.equal(await total(), 0)
  const restore = page.getByRole('dialog', { name: '从账号备份恢复' })
  const preflight = async () => {
    await press(page, '从备份恢复')
    await restore.locator('input[type=file]').setInputFiles({ name: 'my-export.json', mimeType: 'application/json', buffer })
    await press(restore, '预览恢复内容')
    await restore.locator('h3').waitFor()
  }
  await preflight()
  await inspect(page, 'restore')
  assert.equal(await total(), 0)
  await press(restore, '取消')
  await restore.waitFor({ state: 'hidden' })
  assert.equal(await total(), 0)
  await preflight()
  await restore.getByRole('button', { name: /确认补回/ }).click()
  await restore.waitFor({ state: 'hidden' })
  assert.equal(await total(), before)
  const publicCount = await db.get('SELECT count(*) n FROM letters WHERE user_id=? AND is_public=1', [user.id])
  assert.equal(publicCount.n, 0)
  await preflight()
  await restore.getByText('没有需要补回的记录').waitFor()
  await press(restore, '取消')
  await restore.waitFor({ state: 'hidden' })
  console.log('PASS 昵称持久化、导出和清空虚构账号、预览取消、恢复与重复导入')
  const next = random()
  await press(page, '修改密码')
  await page.locator('#current-password').fill(user.password)
  await page.locator('#next-password').fill(next)
  await page.locator('#confirm-password').fill(next)
  await press(page, '确认改密')
  await page.waitForURL(base + '/login?changed=1')
  const old = await page.request.get(base + '/api/user/profile', { headers: { Authorization: 'Bearer ' + user.token } })
  assert.equal(old.status(), 401)
  await login(page, base, { ...user, password: next }, '/profile')
  await page.locator('.account .name', { hasText: '晚潮' }).waitFor()
  console.log('PASS 修改密码、旧会话失效、新密码重新登录')
}

// 真实写入临时数据库，只丢弃浏览器收到的响应。刷新后只允许查询，不能再次 POST。
async function lostDeliveries(page, base, db, uid) {
  const compose = page.locator('.stationery textarea')
  const draft = () => page.evaluate(id => JSON.parse(sessionStorage.getItem('tc_letter_draft_' + id)), uid)
  const count = async () => (await db.get('SELECT COUNT(*) AS n FROM letters WHERE user_id=?', [uid])).n
  const sendUrl = base + '/api/letters/send'
  const attempts = []
  const acceptReload = dialog => dialog.accept()
  page.on('dialog', acceptReload)
  await page.route(sendUrl, async route => {
    const response = await route.fetch({ maxRedirects: 0 })
    const { data } = await response.json()
    attempts.push({ status: response.status(), id: data?.id, body: route.request().postDataJSON() })
    await route.abort('failed')
  })
  for (const kind of ['普通私信', '公开信', '附便笺', '附回忆', '定时信']) {
    const start = await count()
    const sent = attempts.length
    const content = '刚刚还在琴凳上练习的那首曲子。' + kind
    await go(page, base, '/write')
    await press(page, '朋友')
    await page.locator('.salutation input').fill('阿禾')
    await compose.fill(content)
    if (kind !== '普通私信') {
      const extras = page.locator('details.extras')
      await extras.locator('summary').click()
      if (kind === '公开信') await extras.locator('.el-switch__core').click()
      if (kind === '附便笺') {
        await extras.locator('.pick-toggle').filter({ hasText: '私人便笺' }).click()
        await extras.locator('textarea[aria-label="私人便笺"]').fill('便笺只给这一次的回信。')
        await extras.getByText('本次附上这段文字', { exact: true }).click()
      }
      if (kind === '附回忆') {
        await press(page, '附上一段回忆')
        await press(page, '翻看旧信和日记')
        await page.locator('button.event').filter({ hasText: '旧书' }).first().click()
      }
      if (kind === '定时信') {
        await extras.getByText('定时投递', { exact: true }).click()
        const date = page.getByPlaceholder('选择未来日期')
        await date.fill('2099-01-01')
        await date.press('Enter')
      }
      await press(page, '寄出前确认')
    }
    const calls = modelCalls.length
    await press(page, kind === '定时信' ? '保存定时信' : kind === '公开信' ? '公开并寄出' : '寄出这封信')
    await byButton(page, '查询投递结果').waitFor()
    const attempt = attempts.at(-1)
    assert.equal(attempt.status, 200)
    assert.equal(await count(), start + 1)
    assert.equal(!!attempt.body.note, kind === '附便笺')
    assert.equal(!!attempt.body.memoryRef, kind === '附回忆')
    assert.equal(attempt.body.isPublic, kind === '公开信')
    const stored = await draft()
    assert.equal(stored.pendingRequestId, attempt.body.requestId)
    assert.equal(stored.isPublic, false)
    assert.doesNotMatch(JSON.stringify(stored), /便笺只给|旧书|memoryRef|"note"|"memory"/)
    const generated = modelCalls.length
    assert.equal(generated - calls, kind === '定时信' ? 0 : 1)
    const url = base + '/api/letters/receipts/' + attempt.body.requestId
    if (kind === '附便笺') {
      await page.route(url, route => route.abort('failed'), { times: 1 })
      await page.reload()
      await page.getByText(/暂时无法核对/).waitFor()
      assert.equal((await draft()).pendingRequestId, attempt.body.requestId)
      assert.equal(await compose.isVisible(), false)
      await press(page, '查询投递结果')
    } else {
      if (kind === '普通私信') {
        await page.route(url, route => route.fulfill({ json: { code: 200, data: { status: 'processing' } } }), { times: 1 })
      }
      await page.reload()
    }
    if (kind === '定时信') {
      await page.getByText('定时信已封存').waitFor()
      assert.ok(!(await page.locator('body').innerText()).includes(content))
    } else {
      await page.locator('.paper-actions').waitFor()
      assert.ok((await page.locator('.inbox-link').getAttribute('href')).includes('letter=' + attempt.id))
      assert.match(await page.locator('.reader-tools').innerText(), kind === '公开信' ? /已公开/ : /仅自己可见/)
      await press(page, '对照原信')
      await page.locator('.letter-reply').getByText(content, { exact: true }).waitFor()
    }
    assert.equal(await draft(), null)
    assert.equal(attempts.length, sent + 1)
    assert.equal(await count(), start + 1)
    assert.equal(modelCalls.length, generated)
  }
  await page.unroute(sendUrl)
  // 另一个方向：请求根本没有抵达服务端。即使曾选择公开，也只恢复为普通私信草稿。
  const start = await count()
  const calls = modelCalls.length
  const unsent = '这次想说的话还在信纸上。'
  await go(page, base, '/write')
  await press(page, '朋友')
  await compose.fill(unsent)
  await page.locator('details.extras summary').click()
  await page.locator('details.extras .el-switch__core').click()
  await press(page, '寄出前确认')
  await page.route(sendUrl, route => route.abort('failed'), { times: 1 })
  await press(page, '公开并寄出')
  await byButton(page, '查询投递结果').waitFor()
  await inspect(page, 'receipt-offline')
  await page.reload()
  await compose.waitFor()
  assert.equal(await compose.inputValue(), unsent)
  assert.equal((await draft()).pendingRequestId, undefined)
  assert.equal((await draft()).isPublic, false)
  assert.equal(await count(), start)
  assert.equal(modelCalls.length, calls)
  await press(page, '寄出这封信')
  await page.getByText('已存入信箱 · 仅自己可见').waitFor()
  assert.equal(await count(), start + 1)
  page.off('dialog', acceptReload)
  console.log('PASS 五种投递丢失响应后刷新找回原件，未重寄、未重复生成，未暂存附件或公开授权')
  console.log('PASS 未抵达服务端的公开信保留正文，刷新后由本人重新确认寄出范围')
}

async function capsuleLimits(page, base) {
  await go(page, base, '/capsule')
  await page.locator('.capsule-form .el-checkbox').filter({ hasText: '愿望' }).click()
  const wish = page.getByPlaceholder('许下一个愿望...')
  const submit = page.locator('.capsule-form .submit-btn')
  const value = '春'.repeat(10001)
  await wish.fill(value)
  await page.getByText(/愿望最多 10000 个字符，已超出 1 个/).waitFor()
  assert.equal(await wish.inputValue(), value)
  assert.ok(await submit.isDisabled())
  await wish.fill(value.slice(0, -1))
  assert.ok(await submit.isEnabled())
  await page.locator('.capsule-form .el-checkbox').filter({ hasText: '一首歌' }).click()
  await page.getByPlaceholder('对你有特殊意义的歌曲名').fill('歌'.repeat(9996))
  await page.getByPlaceholder('演唱者').fill('小禾')
  await page.getByText(/歌名与演唱者合计最多 10000 个字符，已超出 1 个/).waitFor()
  assert.ok(await submit.isDisabled())
  console.log('PASS 超长胶囊不会截字，缩短后可以封存，歌名和演唱者按合并内容计数')
}

async function exercise({ base, db, request }) {
  const register = async username => {
    const password = random()
    const response = await request('/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, nickname: '南风' })
    })
    assert.equal(response.status, 200)
    const { data } = await response.json()
    return { username, password, id: data.user.id, token: data.token }
  }
  const user = await register('testauthor')
  const admin = await register('testreviewer')
  await db.run("UPDATE users SET role='admin' WHERE id=?", [admin.id])
  for (const [recipient, content, salutation] of [
    ['十年后的朋友', '我在旧书里翻到了那张夏天的车票。', '阿禾'],
    ['十年后的妈妈', '院子里那株栀子开了两朵。', '妈妈']
  ]) {
    await db.run('INSERT INTO letters(user_id,recipient,content,salutation,is_public) VALUES(?,?,?,?,1)',
      [user.id, recipient, content, salutation])
  }
  await db.run("INSERT INTO wall_messages(user_id,content,type) VALUES(?,'测试留言','share')", [user.id])
  await db.run("INSERT INTO capsules(user_id,name,items,open_date,is_public) VALUES(?,'明年再见',?,'2999-01-01',1)",
    [user.id, JSON.stringify(['未开封内容'])])

  const channel = process.env.SMOKE_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : '')
  const browser = await chromium.launch({ channel: channel || undefined, headless: true })
  const errors = []
  const open = async () => {
    const page = await browser.newPage({ viewport: desktop, reducedMotion: 'reduce', serviceWorkers: 'block' })
    page.setDefaultTimeout(9000)
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === base || ['data:', 'blob:'].includes(url.protocol)) return route.continue()
      errors.push('外部请求 ' + url.origin)
      return route.abort()
    })
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', r => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
    })
    return page
  }
  try {
    const page = await open()
    await page.goto(base + '/wall')
    await page.waitForURL(/\/login\?redirect=/)
    assert.equal((await request('/api/wall')).status, 401)
    await login(page, base, user, '/write')
    await writing(page, base, db, user.id)
    await records(page, base, db, user.id)
    await moderation(page, await open(), base, admin)
    await profile(page, base, user, db)
    await lostDeliveries(page, base, db, user.id)
    await capsuleLimits(page, base)
    assert.deepEqual(errors, [])
    console.log('PASS 桌面和手机视口，无页面异常或外部请求。模型由本地固定样本替代。')
  } catch (err) {
    if (errors.length) console.error(errors)
    throw err
  } finally { await browser.close() }
}

isolatedApp({ frontend: true, model }, exercise).catch(err => {
  console.error(err)
  process.exitCode = 1
})
