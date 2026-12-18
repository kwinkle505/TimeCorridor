const assert = require('node:assert/strict')
const { existsSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { randomBytes } = require('node:crypto')
const { chromium } = require('playwright')
const { isolatedApp } = require('./isolated-app')

// Music is intentionally excluded from the source archive. Exercise the real
// decoder against a short local PCM tone when no private MP3 is installed.
function tone() {
  const rate = 16000
  const length = rate * 36
  const buffer = Buffer.alloc(44 + length * 2)
  buffer.write('RIFF')
  buffer.writeUInt32LE(buffer.length - 8, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(rate, 24)
  buffer.writeUInt32LE(rate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(length * 2, 40)
  for (let i = 0; i < length; i++) buffer.writeInt16LE(Math.round(4800 * Math.sin(i * 440 * Math.PI / rate)), 44 + 2 * i)
  return buffer
}

// Observe output without replacing play(), fade timing, the clock, or decoding.
function observeAudio() {
  const audio = { songs: [], gains: [], folds: 0 }
  window.playback = audio
  const createElementSource = AudioContext.prototype.createMediaElementSource
  AudioContext.prototype.createMediaElementSource = function (element) {
    audio.songs.push(element)
    return createElementSource.call(this, element)
  }
  const createGain = AudioContext.prototype.createGain
  AudioContext.prototype.createGain = function () {
    const gain = createGain.call(this)
    if (!audio.meter) {
      audio.meter = this.createAnalyser()
      gain.connect(audio.meter)
    }
    audio.gains.push(gain.gain)
    return gain
  }
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    audio.folds++
    return start.apply(this, args)
  }
  audio.peak = () => {
    const data = new Float32Array(audio.meter.fftSize)
    audio.meter.getFloatTimeDomainData(data)
    return Math.max(...data.map(Math.abs))
  }
}

async function exercise({ base, request }) {
  const password = randomBytes(12).toString('hex')
  const username = 'musiclistener'
  const registration = await request('/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password })
  })
  assert.equal(registration.status, 200)
  const channel = process.env.SMOKE_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : '')
  const browser = await chromium.launch({ channel: channel || undefined, headless: true, args: ['--mute-audio'] })
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 720 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
    page.setDefaultTimeout(10000)
    const errors = []
    const requests = []
    const useTone = !['bgm.mp3', 'bgm-2.mp3', 'bgm-3.mp3'].every(file => existsSync(join(process.env.FRONTEND_DIST, file)))
    const fixture = useTone && tone()
    await page.addInitScript(observeAudio)
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', r => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
    })
    await page.route('**/*', route => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin !== base && !['blob:', 'data:'].includes(url.protocol)) {
        errors.push('外部请求 ' + url.origin)
        return route.abort()
      }
      if (url.pathname.endsWith('.mp3')) {
        requests.push(url.pathname)
        if (fixture) {
          const start = Number(/^bytes=(\d+)-/.exec(req.headers().range)?.[1] || 0)
          return route.fulfill({
            status: 206, body: fixture.subarray(start), contentType: 'audio/wav',
            headers: { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + start + '-' + (fixture.length - 1) + '/' + fixture.length }
          })
        }
      }
      return route.continue()
    })
    const wait = (fn, arg) => page.waitForFunction(fn, arg)
    const button = name => page.getByRole('button', { name, exact: true }).first().click()
    const record = page.locator('.record-button')
    const panel = page.locator('.music-paper')
    const checkCover = n => wait(number => {
      const sleeve = document.querySelector('.music-paper img.sleeve')
      return sleeve?.naturalWidth > 0 && sleeve.src.endsWith('/record-' + number + '.jpg')
    }, n)
    const more = page.locator('.music-more')
    const invite = page.locator('.music-invitation')
    const checkFit = async () => {
      const issues = await page.evaluate(() => {
        const header = document.querySelector('.header-actions').getBoundingClientRect()
        const date = document.querySelector('.dateline').getBoundingClientRect()
        const tip = document.querySelector('.music-invitation')?.getBoundingClientRect()
        const paper = document.querySelector('.music-paper').getBoundingClientRect()
        return [
          document.documentElement.scrollWidth > innerWidth,
          header.right > innerWidth,
          !!tip && tip.bottom > date.top && tip.left < date.right,
          paper.left < 0 || paper.right > innerWidth || paper.bottom > innerHeight
        ]
      })
      assert.ok(!issues.some(Boolean), '导航、日期或唱片面板遮挡 ' + page.viewportSize().width + 'px ' + issues)
    }
    const shot = async name => {
      if (!process.env.SMOKE_SHOTS) return
      mkdirSync(process.env.SMOKE_SHOTS, { recursive: true })
      await page.screenshot({ path: join(process.env.SMOKE_SHOTS, name + '.png'), animations: 'disabled' })
    }

    await page.goto(base)
    await page.locator('.dateline').waitFor()
    await invite.waitFor()
    assert.match(await invite.innerText(), /放一首歌，慢慢写。/)
    await checkFit()
    await shot('music-first')
    assert.deepEqual(requests, [])
    assert.equal(await page.evaluate(() => playback.songs.length), 0)
    await invite.click()
    await wait(() => playback.songs[0]?.currentTime > .25)
    assert.ok(await page.evaluate(() => playback.gains[2].value > 0 && playback.gains[2].value < 1))
    await more.click()
    assert.equal(await panel.getByLabel('音乐音量').inputValue(), '22')
    assert.equal(await record.locator('.vinyl').evaluate(el => getComputedStyle(el).animationName), 'none')
    await checkFit()
    await shot('music-mobile')
    await checkCover(1)
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'hidden' })
    assert.ok(await more.evaluate(el => el === document.activeElement))
    const menu = page.locator('.mobile-nav')
    await page.locator('.mobile-trigger').click()
    await menu.waitFor()
    await more.click()
    await menu.waitFor({ state: 'hidden' })
    await panel.waitFor()
    await page.locator('.mobile-trigger').click()
    await panel.waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    for (const width of [355, 356, 370, 371, 416, 455, 456, 1024, 1025, 1366]) {
      await page.setViewportSize({ width, height: 810 })
      await checkFit()
    }
    await page.locator('.login-link').click()
    await page.locator('.login-card').waitFor()
    assert.ok(await record.isVisible())
    await page.getByPlaceholder('请输入用户名').first().fill(username)
    await page.getByPlaceholder('请输入密码').first().fill(password)
    await page.locator('.submit-btn').first().click()
    await page.waitForURL(base + '/')
    await wait(() => playback.gains[2].value === 1 && playback.peak() > 0)
    assert.ok(await page.evaluate(() => Math.abs(playback.gains[0].value - .22) < .001))
    await page.locator('.hero-actions a[href="/write"]').click()
    await button('朋友')
    await page.locator('.salutation input').fill('阿禾')
    const body = page.locator('.stationery textarea')
    const depth = target => wait(n => Math.abs(playback.gains[1].value - n) < .002, target)
    await body.fill('我动了轻生的念头。')
    await depth(.55)
    await button('寄出这封信')
    await page.locator('.support').waitFor()
    assert.equal(await page.evaluate(() => playback.folds), 0)
    await button('回到信纸')
    await body.fill('今天曲子终于弹完了。我还在琴凳上。')
    await depth(.55)
    let release
    const gate = new Promise(resolve => { release = resolve })
    await page.route('**/api/letters/send', async route => {
      await gate
      await route.continue()
    }, { times: 1 })
    await button('寄出这封信')
    try {
      await depth(.23)
      assert.equal(await page.evaluate(() => playback.folds), 1)
    } finally { release() }
    await page.locator('.paper-actions').waitFor()
    await depth(1)
    assert.ok(await page.evaluate(() => playback.songs.length === 1 && !playback.songs[0].paused && playback.folds === 1))
    console.log('PASS 首页静默、首次邀请、边界宽度、键盘操作、渐入、跨页、写信减弱、帮助静默、寄出与回信恢复')

    await button('深色模式')
    await more.click()
    await button('下一首')
    await wait(() => playback.songs[1]?.currentTime > 0 && playback.songs[0].paused)
    assert.ok(await page.evaluate(() => playback.songs[1].currentSrc.endsWith('/bgm-2.mp3')))
    await shot('music-dark')
    await checkCover(2)
    await panel.getByLabel('音乐音量').fill('17')
    await button('静音')
    await wait(() => playback.gains[0].value === 0 && playback.peak() === 0)
    await button('取消静音')
    assert.equal(await panel.getByLabel('音乐音量').inputValue(), '17')
    await panel.getByLabel('播放进度').fill('11.5')
    await wait(() => playback.songs[1].currentTime > 11.5 && !playback.songs[1].seeking)
    await record.click()
    const at = await page.evaluate(() => playback.songs[1].currentTime)
    assert.ok(at >= 11.5)
    assert.ok(await page.evaluate(() => playback.songs.every(el => el.paused)))
    await record.click()
    await wait(n => playback.songs[1].currentTime > n + .25, at)
    assert.equal(await page.evaluate(() => playback.songs.length), 2)

    await page.goto(base)
    await invite.waitFor()
    assert.match(await invite.innerText(), /继续聆听/)
    const before = requests.length
    assert.equal(await page.evaluate(() => playback.songs.length), 0)
    await more.click()
    assert.equal(requests.length, before)
    assert.equal(await panel.getByLabel('音乐音量').inputValue(), '17')
    assert.ok(Number(await panel.getByLabel('播放进度').inputValue()) >= at)
    await record.click()
    await wait(n => playback.songs[0]?.currentTime > n && !playback.songs[0].seeking, at)
    assert.ok(await page.evaluate(() => playback.songs[0].currentSrc.endsWith('/bgm-2.mp3')))
    await button('下一首')
    await checkCover(3)
    await wait(() => playback.songs[1]?.currentTime > .2 && playback.songs[0].paused)
    assert.ok(await page.evaluate(() => playback.songs[1].currentSrc.endsWith('/bgm-3.mp3')))
    assert.match(await panel.locator('.track').innerText(), /saman\s+Ólafur Arnalds/)
    await shot('music-saman')
    await button('上一首')
    await record.click()
    await wait(() => playback.songs.every(el => el.paused))
    await page.reload()
    await page.locator('.dateline').waitFor()
    assert.equal(await invite.count(), 0)
    assert.equal(await page.evaluate(() => playback.songs.length), 0)
    assert.deepEqual(errors, [])
    console.log('PASS 三曲封面、切歌、暂停、静音、进度与刷新续听、交叉淡入时暂停。音源为' + (useTone ? '本地测试音' : '本机三首 MP3'))
  } finally { await browser.close() }
}

const model = () => '你现在是不是还坐在琴凳上？隔了十年，我最想听的偏偏是你刚刚弹错的那一遍。要是还没合上琴盖，再弹一次吧。这次就当我坐在旁边。'
isolatedApp({ frontend: true, model }, exercise).catch(error => {
  console.error(error)
  process.exitCode = 1
})
