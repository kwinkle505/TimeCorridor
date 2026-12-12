<template>
  <div class="home-page" :class="{ 'home-dark': darkMode }">
    <div class="container home-container">
      <section class="home-hero" aria-labelledby="home-title">
        <div class="hero-copy">
          <div class="dateline">
            <time>{{ dateLabel }}</time>
            <svg width="64" height="18" viewBox="0 0 64 18" aria-hidden="true">
              <path v-for="n in 3" :key="n" :transform="'translate(0 ' + (n-1)*5 + ')'" d="M1 4 Q9 -1 17 4 T33 4 T49 4 T63 4" fill="none" stroke="currentColor"/>
            </svg>
            时空回廊
          </div>
          <h1 id="home-title">写给未来的<br />一封信<span>。</span></h1>
          <p>{{ hasDraft ? '上次的信还在这个标签页里，接着写吧。' : '今天有什么小事，想让十年后的你也知道？' }}</p>
          <div class="hero-actions">
            <router-link to="/write" class="home-button home-button--primary">
              <AppIcon name="el-icon-edit-outline" />
              {{ hasDraft ? '继续写信' : '写一封信' }}
            </router-link>
            <router-link :to="isLoggedIn ? '/inbox' : '/stories'" class="home-button home-button--plain">
              {{ !isLoggedIn ? '浏览故事墙' : unreadDeliveries ? '信箱 · ' + unreadDeliveries + ' 封待查看' : '打开我的信箱' }}
              <AppIcon name="el-icon-right" />
            </router-link>
          </div>
          <router-link v-if="isLoggedIn" to="/timeline" class="archive-link">
            <AppIcon name="el-icon-time" /> 回看我的时光长廊 <AppIcon name="el-icon-right" />
          </router-link>
        </div>
        <figure class="hero-photo" aria-hidden="true">
          <img src="/images/letter-desk.webp" srcset="/images/letter-desk-small.webp 720w, /images/letter-desk.webp 1200w"
            sizes="(max-width: 768px) calc(100vw - 32px), (max-width: 1180px) 50vw, 590px"
            alt="" width="1200" height="900" fetchpriority="high" />
        </figure>
      </section>

      <section class="home-section" v-for="group in groups" :key="group.title" :aria-label="group.title">
        <div class="section-heading">
          <h2>{{ group.title }}</h2>
          <router-link v-if="group.timeline" to="/timeline" class="section-link">时光长廊 · 那年今日 <AppIcon name="el-icon-right" /></router-link>
        </div>
        <div class="feature-grid">
          <router-link v-for="feature in group.items" :key="feature.path" :to="feature.path" class="feature-link">
            <span class="feature-icon" :class="feature.tone"><AppIcon :name="feature.icon" /></span>
            <span class="feature-copy">
              <strong>{{ feature.title }}</strong>
              <span>{{ feature.description }}</span>
            </span>
            <AppIcon name="el-icon-arrow-right" class="feature-arrow" />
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
        <p v-else-if="!recentLetters.length" class="stories-status">还没有公开来信。写信时可以选择公开到故事墙。</p>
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

      <dl v-if="siteStats" class="site-stats" aria-label="平台统计">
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

const groups = [
  {
    title: '记录此刻',
    items: [
      { title: '情绪日记', description: '记下今天，翻看往日心情', icon: 'el-icon-notebook-2', path: '/journal', tone: 'tone-gold' },
      { title: '情绪树洞', description: '说出心情，收到一句回应', icon: 'el-icon-chat-dot-round', path: '/treehole', tone: 'tone-sage' },
      { title: '时光胶囊', description: '为一段记忆约定开启日期', icon: 'el-icon-box', path: '/capsule', tone: 'tone-clay' }
    ]
  },
  {
    title: '日积月累', timeline: true,
    items: [
      { title: '每日挑战', description: '做一件小事，记下一次打卡', icon: 'el-icon-date', path: '/challenge', tone: 'tone-blue' },
      { title: '星光收集册', description: '看看点亮的徽章和下一步', icon: 'el-icon-star-off', path: '/badges', tone: 'tone-gold' },
      { title: '年度回顾', description: '回看这一年的信与日记', icon: 'el-icon-reading', path: '/review', tone: 'tone-clay' }
    ]
  },
  {
    title: '随处逛逛',
    items: [
      { title: '今日句签', description: '收藏今天打动你的一句话', icon: 'el-icon-collection-tag', path: '/quote', tone: 'tone-gold' },
      { title: '留言墙', description: '给陌生人留下一句话', icon: 'el-icon-postcard', path: '/wall', tone: 'tone-clay' },
      { title: '胶囊陈列馆', description: '看看他人公开的时光胶囊', icon: 'el-icon-reading', path: '/gallery', tone: 'tone-sage' }
    ]
  }
]

export default {
  name: 'HomePage',
  data() {
    return { groups, siteStats: null, recentLetters: [], storiesLoading: true, storiesError: false }
  },
  computed: {
    ...mapState('letter', ['unreadDeliveries']),
    ...mapState('settings', ['darkMode']),
    ...mapGetters('auth', ['isLoggedIn']),
    dateLabel() {
      return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date())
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
  methods: {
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
  --paper: #f9f5ee;
  --sheet: #fffdf9;
  --ink: #302821;
  --muted: #665a4e;
  --line: #e5dace;
  --brand: #984a34;
  --brand-hover: #773925;
  --on-brand: #fffaf4;
  --frame: #eadacd;
  background: var(--paper);
  color: var(--ink);
}

.home-dark {
  --paper: #171b22;
  --sheet: #222831;
  --ink: #f2e8db;
  --muted: #c0b4a7;
  --line: #41424a;
  --brand: #ecab89;
  --brand-hover: #f6c3aa;
  --on-brand: #2d1e18;
  --frame: #342d2a;
}

.home-container { max-width: 1180px; padding-bottom: 64px; }
.home-hero {
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  gap: clamp(32px, 6vw, 88px);
  align-items: center;
  padding: clamp(36px, 5vw, 76px) 0;
}

.dateline, .archive-link { display: flex; align-items: center; gap: 10px; color: var(--brand); font-size: 14px; }
.dateline { font-family: Georgia, 'Songti SC', SimSun, serif; letter-spacing: .04em; margin-bottom: 22px; }
.archive-link { width: fit-content; min-height: 44px; margin-top: 8px; }
.archive-link:hover { text-decoration: underline; text-underline-offset: 5px; }
@media (max-width: 420px) { .dateline { font-size: 12px; gap: 6px; margin-bottom: 15px; } .dateline svg { width: 42px; } }
.hero-copy h1 {
  color: var(--ink);
  font-family: 'Noto Serif SC', 'Songti SC', SimSun, serif;
  font-size: clamp(42px, 5.7vw, 82px);
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: -0.04em;
  margin-bottom: 22px;

  span { color: var(--brand); }
}

.hero-copy p { max-width: 25em; color: var(--muted); line-height: 1.9; font-size: clamp(15px, 1.33vw, 18px); }
.hero-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 27px; }

.home-button {
  display: inline-flex;
  min-height: 46px;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 10px 17px;
  border-radius: 10px;
  border: 1px solid transparent;
  font-size: 14px;
  font-weight: 600;
  transition: background-color 160ms ease, border-color 160ms ease;
}

.home-button--primary { color: var(--on-brand); background: var(--brand); }
.home-button--primary:hover { background: var(--brand-hover); }
.home-button--plain { color: var(--ink); border-color: var(--line); }
.home-button--plain:hover { background: var(--sheet); border-color: var(--brand); }

.hero-photo {
  overflow: hidden;
  margin: 0;
  position: relative;
  border: 1px solid var(--frame);
  transform: rotate(1.2deg);
  padding: clamp(7px, 1vw, 13px);
  background: var(--sheet);
  border-radius: 4px;
  box-shadow: 0 14px 30px #4d30151a;
  &::after {
    content: '';
    position: absolute;
    inset: 0 auto auto 38%;
    width: 24%;
    height: 6%;
    background: #d8bd8fb3;
    transform: rotate(-4deg);
    clip-path: polygon(0 0,100% 0,98% 30%,100% 65%,98% 100%,0 100%,2% 60%);
  }
  aspect-ratio: 5 / 4;

  img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 52%; }
}

.home-section {
  padding: 24px 0 28px;
  border-top: 1px solid var(--line);
}

.section-heading { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px 16px; margin-bottom: 18px; }
.section-heading h2 { color: var(--ink); font-size: clamp(23px, 2.75vw, 32px); }
.section-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--brand);
  font-size: 14px;
  font-weight: 600;
  background: none;
  border: 0;
  cursor: pointer;
}

.section-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.feature-grid, .recent-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.feature-link, .recent-letter {
  display: flex;
  padding: 14px;
  align-items: center;
  gap: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  min-width: 0;
  background: var(--sheet);
  color: var(--ink);
  transition: border-color 160ms ease, transform 160ms ease;
}

.feature-icon {
  display: grid;
  place-items: center;
  flex: 0 0 38px;
  height: 38px;
  border-radius: 9px;
  font-size: 18px;
}

.tone-sage { color: #3d594b; background: #e5eee6; }
.tone-clay { color: #804534; background: #f6e4d9; }
.tone-gold { color: #715123; background: #f3ead8; }
.tone-blue { color: #465d74; background: #e9eef3; }
.feature-copy { display: flex; flex: 1; min-width: 0; flex-direction: column; }
.feature-copy strong { font-size: 15px; }
.feature-copy span { color: var(--muted); font-size: 13px; }
.feature-arrow { flex: none; color: var(--muted); }
.recent-grid { list-style: none; }
.recent-grid li { min-width: 0; }
.recent-letter { flex-direction: column; align-items: stretch; height: 100%; padding: 18px; }
.recent-label { font-weight: 600; overflow-wrap: anywhere; }
.recent-letter p {
  min-height: 5.1em;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  color: var(--muted);
  line-height: 1.7;
}

.recent-meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; color: var(--muted); font-size: 12px; }
.recent-meta span { overflow-wrap: anywhere; }
.stories-status { color: var(--muted); padding: 12px 0; font-size: 14px; }
.stories-status .section-link { margin-left: 12px; min-height: 44px; }

.site-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  border-top: 1px solid var(--line);
  padding-top: 24px;
}

.site-stats > div { display: flex; flex-direction: column-reverse; }
.site-stats dt { color: var(--muted); font-size: 13px; }
.site-stats dd { color: var(--ink); font-size: clamp(24px, 3vw, 33px); line-height: 1.3; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }

@media (hover: hover) {
  .feature-link:hover, .recent-letter:hover { border-color: var(--brand); transform: translateY(-2px); }
}

@media (max-width: @screen-md) {
  .feature-link { gap: 8px; padding: 12px; }
  .feature-arrow { display: none; }
}

@media (max-width: @screen-sm) {
  .home-container { padding-bottom: 40px; }
  .home-hero { grid-template-columns: minmax(0, 1fr); gap: 25px; padding: 30px 0; }
  .hero-copy h1 { font-size: clamp(41px, 8.6vw, 62px); margin-bottom: 14px; }
  .hero-copy p { line-height: 1.7; }
  .hero-actions { margin-top: 20px; }
  .hero-photo { aspect-ratio: 16 / 10; }
  .home-section { padding: 25px 0 27px; }
  .feature-grid, .recent-grid { grid-template-columns: 1fr; }
  .recent-letter p { min-height: 0; }
}

@media (max-width: @screen-xs) {
  .feature-grid { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .feature-link { min-height: 60px; padding: 10px 12px; }
  .site-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
