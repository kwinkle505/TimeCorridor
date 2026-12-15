<template>
  <div class="home-page">
    <section class="home-hero" aria-labelledby="home-title">
      <img class="coast" :src="coast"
        width="2172" height="724" alt="" fetchpriority="high" />
      <svg class="glints" viewBox="0 0 96 56" fill="currentColor" aria-hidden="true">
        <path v-for="point in ['translate(16 30)', 'translate(72 46) scale(.7)', 'translate(50 10) scale(.6)']"
          :key="point" :transform="point" d="M0-10 Q1-1 8 0 Q1 1 0 10 Q-1 1-8 0 Q-1-1 0-10" />
      </svg>
      <div class="container home-container hero-copy">
        <div class="dateline">
          <svg width="50" height="17" viewBox="0 0 50 17" aria-hidden="true">
            <path v-for="n in 3" :key="n" :transform="'translate(0 ' + (n-1)*5 + ')'" d="M1 4 Q7 0 13 4 T25 4 T37 4 T49 4" fill="none" stroke="currentColor" />
          </svg>
          <time>{{ dateLabel }}</time>
        </div>
        <h1 id="home-title">把今天，<br />寄给十年后<span aria-hidden="true">亲启</span></h1>
        <p>{{ hasDraft ? '上次那封信还在，接着写吧。' : '写给想念的人，收一封从十年后寄回的信。' }}</p>
        <div class="hero-actions">
          <router-link to="/write" class="home-button">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 21 16 8M6 18c-1-6 3-11 8-13l7-2-1 5-5 3h4l-2 3c-2 2-5 4-11 4Z" />
            </svg>
            {{ hasDraft ? '继续写信' : '写一封信' }}
          </router-link>
          <router-link :to="isLoggedIn ? '/inbox' : '/stories'" class="hero-more">
            {{ !isLoggedIn ? '浏览故事墙' : unreadDeliveries ? '信箱 · ' + unreadDeliveries + ' 封待拆' : '打开我的信箱' }}
            <AppIcon name="el-icon-right" />
          </router-link>
        </div>
      </div>
    </section>
    <div class="container home-container">
      <section class="home-section moments" aria-labelledby="moments-title">
        <div class="section-heading">
          <h2 id="moments-title">记录此刻</h2>
          <router-link to="/timeline" class="section-link">时光长廊 <AppIcon name="el-icon-right" /></router-link>
        </div>
        <div class="feature-grid">
          <router-link v-for="feature in moments" :key="feature.path" :to="feature.path" class="feature-link" :class="feature.tone">
            <img :src="'/images/post/' + feature.art + '.webp'" alt="" width="120" height="120" />
            <span class="feature-copy">
              <strong>{{ feature.title }}</strong>
              <span>{{ feature.description }}</span>
            </span>
            <AppIcon name="el-icon-right" class="feature-arrow" />
          </router-link>
        </div>
      </section>

      <section class="home-section" aria-labelledby="stories-title">
        <div class="section-heading">
          <h2 id="stories-title">最新公开来信</h2>
          <router-link to="/stories" class="section-link">浏览故事墙 <AppIcon name="el-icon-right" /></router-link>
        </div>
        <p v-if="storiesLoading" class="stories-status" role="status">正在加载来信…</p>
        <div v-else-if="storiesError" class="stories-status">
          <span role="alert">暂时无法加载来信。</span>
          <button type="button" class="section-link" @click="loadStories">重试</button>
        </div>
        <div v-else-if="!recentLetters.length" class="stories-status quiet-coast">
          <PaperBoat />
          <p>还没有公开来信。只有写信人愿意公开的信，才会出现在这里。</p>
        </div>
        <ul v-else class="recent-grid">
          <li v-for="letter in recentLetters" :key="letter.id">
            <router-link :to="{ name: 'Stories', query: { letter: String(letter.id) } }" class="recent-letter">
              <span class="recent-label">写给{{ letter.recipient || '未来' }}</span>
              <p>{{ letter.content }}</p>
              <span class="recent-meta">
                <span>{{ letter.author_name || '匿名作者' }}</span>
                <span>{{ letterDate(letter) }}</span>
              </span>
            </router-link>
          </li>
        </ul>
      </section>

      <div class="directions">
        <section v-for="group in groups" :key="group.title" class="home-section">
          <div class="section-heading">
            <h2>{{ group.title }}</h2>
          </div>
          <router-link v-for="item in group.items" :key="item.path" :to="item.path" class="directory-item">
            <AppIcon :name="item.icon" />
            <strong>{{ item.title }}</strong>
            <span>{{ item.description }}</span>
            <AppIcon name="el-icon-arrow-right" />
          </router-link>
        </section>
      </div>
      <dl v-if="siteStats && statsList.some(item => item.value > 0)" class="site-stats" aria-label="平台统计">
        <div v-for="item in statsList" :key="item.label">
          <dt>{{ item.label }}</dt>
          <dd>{{ item.value.toLocaleString('zh-CN') }}</dd>
        </div>
      </dl>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapState } from 'vuex'
import { letterApi, statsApi } from '@/api'
import { formatDate } from '@/utils/helpers'
import PaperBoat from '@/components/common/PaperBoat.vue'

const moments = [
  { title: '情绪日记', description: '记下今天的心情', art: 'diary', path: '/journal', tone: 'tone-gold' },
  { title: '情绪树洞', description: '找个地方说说心事', art: 'tree', path: '/treehole', tone: 'tone-sage' },
  { title: '时光胶囊', description: '把记忆留给某一天', art: 'bottle', path: '/capsule', tone: 'tone-blue' }
]

const groups = [
  {
    title: '日积月累',
    items: [
      { title: '每日挑战', description: '做一件小事，记下一次打卡', icon: 'el-icon-date', path: '/challenge' },
      { title: '星光收集册', description: '看看点亮的徽章和下一步', icon: 'el-icon-star-off', path: '/badges' },
      { title: '年度回顾', description: '回看这一年的信与日记', icon: 'el-icon-reading', path: '/review' }
    ]
  },
  {
    title: '随处逛逛',
    items: [
      { title: '今日句签', description: '收藏今天打动你的一句话', icon: 'el-icon-collection-tag', path: '/quote' },
      { title: '留言墙', description: '给陌生人留下一句话', icon: 'el-icon-postcard', path: '/wall' },
      { title: '胶囊陈列馆', description: '看看他人公开的时光胶囊', icon: 'el-icon-reading', path: '/gallery' }
    ]
  }
]

export default {
  name: 'HomePage',
  components: { PaperBoat },
  data() {
    return { moments, groups, today: new Date(), siteStats: null, recentLetters: [], storiesLoading: true, storiesError: false }
  },
  computed: {
    ...mapState('letter', ['unreadDeliveries']),
    ...mapState('settings', ['darkMode']),
    ...mapGetters('auth', ['isLoggedIn']),
    coast() { return this.darkMode ? '/images/post/moonlit.webp' : '/images/post/coast.webp' },
    dateLabel() {
      const now = this.today
      return now.toLocaleDateString('zh-CN', { dateStyle: 'long' }) + '  ' + now.toLocaleDateString('zh-CN', { weekday: 'long' })
    },
    hasDraft() {
      const id = this.$store.state.auth.user?.id
      try {
        return Boolean(id && sessionStorage.getItem('tc_letter_draft_' + id))
      } catch {
        return false
      }
    },
    statsList() {
      return [
        { value: this.siteStats.letterCount || 0, label: '公开信件' },
        { value: this.siteStats.wallMessageCount || 0, label: '留言' },
        { value: this.siteStats.treeholeCount || 0, label: '树洞倾诉' },
        { value: this.siteStats.capsulesCount || 0, label: '公开胶囊' }
      ]
    }
  },
  created() {
    this.loadStories()
    this.loadSiteStats()
  },
  mounted() {
    this.refreshDate()
    document.addEventListener('visibilitychange', this.refreshDate)
  },
  beforeUnmount() {
    clearTimeout(this.midnightTimer)
    document.removeEventListener('visibilitychange', this.refreshDate)
  },
  methods: {
    refreshDate() {
      clearTimeout(this.midnightTimer)
      if (document.hidden) return
      this.today = new Date()
      const tomorrow = new Date(this.today)
      tomorrow.setHours(24, 0, 0, 0)
      this.midnightTimer = setTimeout(this.refreshDate, tomorrow - this.today)
    },
    async loadStories() {
      this.storiesLoading = true
      this.storiesError = false
      try {
        const { list } = await letterApi.getPublicLetters({ page: 1, size: 3 })
        this.recentLetters = list
      } catch {
        this.storiesError = true
      } finally {
        this.storiesLoading = false
      }
    },
    async loadSiteStats() {
      try {
        this.siteStats = await statsApi.getPublicStats()
      } catch {
        this.siteStats = null
      }
    },
    letterDate(letter) {
      return letter.write_date || formatDate(letter.created_at, 'YYYY-MM-DD')
    }
  }
}
</script>

<style lang="less" scoped>
.home-page {
  --ink: var(--tc-ink);
  --muted: var(--tc-muted);
  --line: var(--tc-edge);
  --sheet: var(--tc-paper);
  --brand: var(--tc-teal);
  --sky: #fff2dc;
  color: var(--ink);
}
.dark-mode .home-page { --sky: #06263b; }
.home-container { max-width: 1200px; }
.home-hero {
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: center;
  background: var(--sky);
  min-height: clamp(410px, 34vw, 640px);
}
.glints { position: absolute; left: 46%; top: 54%; width: 7%; color: #fffde9; pointer-events: none; }
.glints path { opacity: 0; animation: glint 5.4s ease-in-out infinite; }
.glints path:nth-child(2) { animation-delay: 2.1s; }
.glints path:nth-child(3) { animation-delay: .7s; }
@keyframes glint { 0%, 38%, 100% { opacity: 0; } 19% { opacity: .92; } }
@media (prefers-reduced-motion: reduce), (max-width: 1100px) { .glints { display: none; } }
.coast { position: absolute; inset: 0; z-index: -2; height: 100%; width: 100%; object-fit: cover; object-position: 65% center; }
.home-hero::before { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(90deg, transparent 5%, #fff4df99 28%, transparent 53%); }
.dark-mode .home-hero::before { background: linear-gradient(90deg, transparent, #04263c99 29%, transparent 50%); }
.hero-copy { width: 100%; padding-block: clamp(40px, 4vw, 70px); }
.dateline { display: flex; align-items: center; gap: 14px; font-size: 14px; letter-spacing: .1em; color: var(--brand); }
.dateline time { white-space: pre-wrap; }
.dateline svg { color: var(--seal); }
.hero-copy h1 {
  font: 650 clamp(54px, 4.85vw, 85px)/1.27 var(--tc-serif);
  letter-spacing: .045em;
  margin: .27em 0;
  color: var(--ink);
}
.hero-copy h1 span {
  display: inline-block;
  writing-mode: vertical-rl;
  vertical-align: .12em;
  color: #fff8e9;
  background: #ab3c2c;
  font: 600 .245em/1.4 var(--tc-serif);
  letter-spacing: .1em;
  padding: .32em .08em .22em;
  border-radius: 4px 3px 5px 3px;
  margin-left: .7em;
  box-shadow: inset 0 0 0 2px #ab3c2c, inset 0 0 0 3px #f8c7a5;
  transform: rotate(3deg);
}
.hero-copy p { font-size: clamp(15px, 1.2vw, 19px); line-height: 1.85; letter-spacing: .045em; }
.hero-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 14px 32px; margin-top: clamp(23px, 2vw, 36px); }
.home-button, .hero-more, .section-link { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 44px; }
.home-button {
  padding: 12px 30px;
  color: var(--tc-on-teal);
  background: var(--brand);
  font-size: 17px;
  font-weight: 500;
  letter-spacing: .1em;
  border-radius: 8px;
  box-shadow: 0 5px 12px #13393418;
}
.hero-more { font-size: 15px; color: var(--ink); }
.hero-more .app-icon, .section-link .app-icon { font-size: 18px; transition: transform .2s; }
.home-button:hover { transform: translateY(-2px); filter: brightness(1.1); }
.hero-more:hover .app-icon, .section-link:hover .app-icon { transform: translateX(4px); }
.home-section { padding-top: clamp(32px, 3vw, 52px); }
.section-heading { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px 16px; margin-bottom: 17px; }
.section-heading h2 { display: flex; gap: 15px; align-items: center; font: 680 clamp(23px, 2vw, 30px)/1.4 var(--tc-serif); letter-spacing: .06em; color: var(--ink); }
.section-heading h2::after {
  content: ''; width: 42px; height: 9px; color: var(--seal); opacity: .88;
  background: linear-gradient(currentColor,currentColor) left center / 31px 1px no-repeat, radial-gradient(circle, currentColor 2px, transparent 2.7px) right center / 8px 8px no-repeat;
}
.section-link { color: var(--brand); background: none; border: 0; font: inherit; font-size: 14px; cursor: pointer; }
.section-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.feature-grid, .recent-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(14px, 1.6vw, 24px); }
.feature-link, .recent-letter {
  position: relative; display: flex; min-width: 0; align-items: center; gap: clamp(10px, 1.35vw, 22px);
  padding: clamp(16px, 1.35vw, 24px); border: 1px solid var(--line); border-radius: 12px;
  color: var(--ink); background: var(--sheet);
  transition: box-shadow .24s ease, transform .24s ease, border-color .24s ease;
}
.tone-gold { --tint: #d69c47; }
.tone-sage { --tint: #76a17a; }
.tone-blue { --tint: #62a4b3; }
.feature-link {
  background: color-mix(in srgb, var(--tint) 10%, var(--sheet));
  border-color: color-mix(in srgb, var(--tint) 26%, var(--sheet));
}
.feature-link img { width: 32%; height: auto; flex: none; transition: transform .32s; }
.feature-copy { min-width: 0; display: grid; gap: 8px; }
.feature-copy strong { font: 650 clamp(18px, 1.56vw, 23px)/1.4 var(--tc-serif); letter-spacing: .03em; }
.feature-copy span { color: var(--muted); font-size: 14px; line-height: 1.6; }
.feature-arrow { color: var(--brand); margin-left: auto; flex: none; font-size: 19px; }
.recent-grid { list-style: none; }
.recent-grid li { min-width: 0; }
.recent-letter { border-radius: 3px; flex-direction: column; align-items: stretch; height: 100%; padding: clamp(20px, 2vw, 32px); }
.recent-label {
  font: 650 19px/1.6 var(--tc-serif); color: var(--brand); overflow-wrap: anywhere; padding-right: 40px;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.recent-letter::before {
  content: ''; position: absolute; right: 20px; top: 18px; width: 29px; height: 36px; transform: rotate(6deg);
  border: 2px dotted var(--sheet); background: #e5c6a0; outline: 1px solid #a891712e;
  box-shadow: inset 0 0 0 3px #fff7dd;
  background-image: radial-gradient(circle at 66% 36%, #fff6cb 13%, transparent 14%), linear-gradient(155deg,transparent 52%,#b16b46 53% 67%, #965237 68%);
}
.recent-grid li:nth-child(2) .recent-letter::before { filter: hue-rotate(135deg) saturate(.58); }
.recent-grid li:nth-child(3) .recent-letter::before { filter: hue-rotate(43deg) saturate(.7); }
.recent-letter p {
  min-height: 6em; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere;
  font: 16px/2 var(--tc-serif);
  background: repeating-linear-gradient(transparent 0 calc(2em - 1px), var(--line) calc(2em - 1px) 2em);
}
.recent-meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; color: var(--muted); font-size: 13px; }
.recent-meta span { overflow-wrap: anywhere; }
.stories-status { color: var(--muted); padding: 12px 0; font-size: 14px; }
.quiet-coast {
  display: flex; align-items: center; justify-content: center; gap: 12px 28px; flex-wrap: wrap;
  padding: 22px 12px; text-align: center; text-wrap: balance;
  border-block: 1px dashed var(--line);
}
.quiet-coast .paper-boat { margin: 0; width: 136px; }
.directions { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 0 7%; }
.directory-item { display: flex; align-items: center; gap: 16px; color: var(--ink); border-bottom: 1px solid var(--line); padding: 16px 0; }
.directory-item:hover, .directory-item .app-icon { color: var(--brand); }
.directory-item .app-icon { font-size: 19px; flex: none; }
.directory-item .app-icon:last-child { margin-left: auto; font-size: 14px; }
.directory-item span:not(.app-icon) { color: var(--muted); font-size: 14px; }
.directory-item strong { flex: none; font-weight: 500; }
.site-stats { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 16px; padding-block: 48px 58px; text-align: center; }
.site-stats > div { display: flex; flex-direction: column-reverse; }
.site-stats dt { color: var(--muted); font-size: 13px; }
.site-stats dd { color: var(--brand); font: 28px/1.5 Georgia, serif; overflow-wrap: anywhere; }
.directions:last-child { padding-bottom: 48px; }
@media (hover:hover) {
  .feature-link:hover, .recent-letter:hover { transform: translateY(-3px); box-shadow: 0 10px 22px #2e4e4610; border-color: var(--brand); }
  .feature-link:hover img { transform: scale(1.045) rotate(-3deg); }
}
@media (min-width: 1680px) {
  .hero-copy { max-width: 82%; }
}
@media (max-width: 1150px) {
  .feature-arrow { display: none; }
  .hero-copy { padding-inline: 6%; }
  .home-hero::before { background: linear-gradient(90deg, var(--sky) 2%, transparent 63%); }
  .feature-link img { width: 35%; }
}
@media (max-width: 950px) {
  .coast { object-position: 73% center; }
  .home-hero { min-height: 358px; }
  .hero-copy h1 { font-size: 46px; }
  .hero-copy p { max-width: 22em; letter-spacing: 0; }
  .home-hero::before, .dark-mode .home-hero::before { background: linear-gradient(90deg, var(--sky), color-mix(in srgb, var(--sky) 85%, transparent) 37%, transparent 67%); }
  .hero-actions { gap: 12px 20px; }
  .home-button { padding-inline: 20px; }
  .feature-link { flex-direction: column; text-align: center; }
  .feature-link img { width: 96px; }
  .feature-copy { gap: 4px; }
  .directory-item { gap: 10px; }
  .directions { gap: 0 4%; }
}
@media (max-width: 700px) {
  .home-hero {
    --shore-height: clamp(250px, 68vw, 345px);
    display: block;
    background: var(--sky) url('/images/post/coast.webp') left top / 400% auto no-repeat;
  }
  .hero-copy { padding: 28px 24px clamp(224px, 59vw, 310px); }
  // 窄屏用同一张画分别取景，月亮在标题右上，邮筒留在下方。
  .dark-mode .home-hero {
    background-image: url('/images/post/moonlit.webp');
    background-size: min(337vw, 1850px) auto;
    background-position: calc(56% + 28vw) top;
  }
  .hero-copy h1 { font-size: clamp(38px, 10vw, 52px); margin: .3em 0; }
  .hero-copy p { max-width: none; font-size: 14px; letter-spacing: 0; }
  .hero-actions { gap: 8px 20px; margin-top: 15px; }
  .home-button { font-size: 15px; padding: 9px 20px; }
  .hero-more { font-size: 14px; }
  .dateline { font-size: 12px; }
  .coast { inset: auto 0 0; height: var(--shore-height); object-position: 86% center; }
  .home-hero::before {
    background: linear-gradient(transparent, var(--sky) calc(100% - var(--shore-height)), transparent calc(100% - .65 * var(--shore-height)));
  }
  .dark-mode .home-hero::before {
    background: linear-gradient(transparent 5%, var(--sky) var(--sky-end, calc(100% - var(--shore-height))),
      var(--sky) calc(100% - .84 * var(--shore-height)), transparent calc(100% - .68 * var(--shore-height)));
  }
  .feature-grid, .recent-grid, .directions { grid-template-columns: 1fr; }
  .feature-link { flex-direction: row; text-align: left; gap: 18px; padding: 10px 18px 10px 12px; }
  .feature-link img { width: 80px; }
  .feature-arrow { display: inline-flex; }
  .section-heading { margin-bottom: 12px; }
  .home-section { padding-top: 24px; }
  .site-stats { padding-block: 32px; gap: 8px; }
  .site-stats dd { font-size: 22px; }
  .site-stats dt { font-size: 12px; }
}
@media (max-width: 416px) {
  .home-hero { --sky-end: 53vw; }
}
@media (max-width: 368px) {
  .hero-copy { padding-inline: 16px; }
  .hero-copy p { font-size: 13px; }
  .hero-actions { gap: 8px 12px; }
  .home-button { padding-inline: 14px; }
  .feature-link { gap: 12px; }
  .directory-item span:not(.app-icon) { font-size: 12px; }
}
</style>
