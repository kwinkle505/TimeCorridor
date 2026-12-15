<template>
  <div class="container annual-page" :class="{ 'annual-dark': darkMode }">
    <header class="annual-heading">
      <div>
        <h1 class="page-title">我的年度回顾</h1>
        <p class="page-subtitle">回看这一年的信件、日记与打卡记录。</p>
      </div>
      <el-select v-if="years.length" v-model="selectedYear" aria-label="回顾年份" :disabled="loading" @change="loadReview">
        <el-option v-for="year in years" :key="year" :label="year + ' 年'" :value="year" />
      </el-select>
    </header>

    <p v-if="loading" class="review-status" role="status">正在整理年度记录…</p>
    <div v-else-if="error" class="review-status" role="alert">
      <p>{{ error }}</p>
      <el-button @click="loadReview(selectedYear)">重试</el-button>
    </div>
    <template v-else-if="review">
      <section v-if="!hasActivity" class="review-status card">
        <img src="/images/post/diary.webp" width="96" height="96" alt="" />
        <h2>{{ review.year }} 年还没有记录</h2>
        <p>从今天开始，留下一点值得回望的事。</p>
        <div class="review-links">
          <router-link to="/journal">写一篇日记</router-link>
          <router-link to="/write">写一封信</router-link>
        </div>
      </section>
      <template v-else>
        <section class="summary">
          <div>
            <h2>{{ review.year }} 年，有 {{ review.activeDays }} 天留下了足迹。</h2>
            <p>写信、收定时信、日记、树洞、胶囊和打卡，同一天只计一次。</p>
          </div>
          <YearCard :review="review" />
        </section>
        <dl class="year-totals" aria-label="全年记录概览">
          <div v-for="stat in statCards" :key="stat.label" class="card">
            <dt>{{ stat.label }}</dt>
            <dd>{{ stat.value }} <span>{{ stat.unit }}</span></dd>
          </div>
        </dl>

        <div class="annual-charts">
          <section class="card">
            <h2>年度关键词</h2>
            <p class="chart-caption">按已可读原信和日记匹配预设主题。同一主题每篇只计一次。</p>
            <div v-if="review.themes.length" class="themes">
              <span v-for="item in review.themes" :key="item.label">{{ item.label }} · {{ item.count }} 篇</span>
            </div>
            <p v-else>还没有命中这些主题的记录。</p>
          </section>
          <section class="card">
            <h2>这一年的第一次</h2>
            <ol class="steps">
              <li v-for="event in review.milestones" :key="event.kind"><time>{{ event.day.slice(5) }}</time>{{ labels[event.kind] }}</li>
            </ol>
            <router-link class="archive" to="/timeline">打开时光长廊 →</router-link>
          </section>
        </div>
        <WritingCalendar v-if="review.totals.letters" :key="review.year" :review="review" />
        <div class="annual-charts">
          <section class="card monthly-chart" aria-labelledby="annual-months">
            <h2 id="annual-months">每月留下的记录</h2>
            <p class="chart-caption">合计信件、日记、树洞、胶囊和打卡。</p>
            <ol class="month-bars">
              <li v-for="row in monthActivity" :key="row.month">
                <span>{{ row.month }} 月</span>
                <span class="month-track" aria-hidden="true">
                  <span class="month-fill" :style="{ width: (row.total / maxMonthlyActivity * 100) + '%' }" />
                </span>
                <strong>{{ row.total }}</strong>
              </li>
            </ol>
          </section>

          <section class="card annual-moods" aria-labelledby="annual-moods">
            <h2 id="annual-moods">日记里的心情</h2>
            <p v-if="!moodActivity.length" class="chart-caption">这一年还没有写下心情日记。</p>
            <div v-else class="ring" :style="{ background: gradient }" aria-hidden="true"><span>{{ review.totals.journal }} 天</span></div>
            <ul v-if="moodActivity.length" class="mood-bars">
              <li v-for="(mood, i) in moodActivity" :key="mood.value">
                <span>{{ mood.label }}</span>
                <span class="month-track" aria-hidden="true">
                  <span class="month-fill mood-fill" :style="{ background: colors[i], width: (mood.count / review.totals.journal * 100) + '%' }" />
                </span>
                <strong>{{ mood.count }} 天 · {{ Math.round(mood.count * 100 / review.totals.journal) }}%</strong>
              </li>
            </ul>
            <div class="review-links">
              <router-link :to="{ name: 'Journal' }">打开情绪日记</router-link>
              <router-link :to="{ name: 'Challenge' }">查看打卡日历</router-link>
            </div>
          </section>
        </div>
      </template>
    </template>
  </div>
</template>

<script>
import { mapState } from 'vuex'
import YearCard from '@/components/YearCard.vue'
import WritingCalendar from '@/components/WritingCalendar.vue'
import { userApi } from '@/api'

export default {
  name: 'AnnualReview',
  components: { YearCard, WritingCalendar },
  data() {
    return {
      labels: { letters: '写下第一封信', journal: '写下第一篇日记', treehole: '在树洞开口', capsules: '封存第一个胶囊', checkIns: '完成第一次打卡', delivered: '收到第一封定时信' },
      colors: ['#517d70', '#d08954', '#778bbc', '#ad6980', '#927cb0', '#c6a43b'],
      selectedYear: '', years: [], review: null, loading: true, error: '', request: 0 }
  },
  computed: {
    ...mapState('settings', ['darkMode']),
    gradient() {
      let start = 0
      const parts = this.moodActivity.map((mood, i) => {
        const end = start + mood.count * 100 / this.review.totals.journal
        const slice = this.colors[i] + ' ' + start + '% ' + end + '%'
        start = end
        return slice
      })
      return 'conic-gradient(' + parts.join(',') + ')'
    },
    hasActivity() {
      return Object.values(this.review?.totals || {}).some(Boolean)
    },
    statCards() {
      const { totals, longestStreak } = this.review
      return [
        { label: '写下的信', value: totals.letters, unit: '封' },
        { label: '收到的定时信', value: totals.delivered, unit: '封' },
        { label: '情绪日记', value: totals.journal, unit: '天' },
        { label: '树洞倾诉', value: totals.treehole, unit: '次' },
        { label: '封存胶囊', value: totals.capsules, unit: '个' },
        { label: '打卡记录', value: totals.checkIns, unit: '天' },
        { label: '写信天数', value: Object.keys(this.review.writingDays).length, unit: '天' },
        { label: '最长连续打卡', value: longestStreak, unit: '天' }
      ]
    },
    monthActivity() {
      return this.review.months.map(({ month, ...counts }) => ({
        month, total: Object.values(counts).reduce((sum, count) => sum + count, 0)
      }))
    },
    maxMonthlyActivity() {
      return Math.max(1, ...this.monthActivity.map(row => row.total))
    },
    moodActivity() {
      return this.review.moods.filter(mood => mood.count > 0).sort((a, b) => b.count - a.count)
    }
  },
  mounted() {
    this.loadReview()
  },
  methods: {
    async loadReview(year) {
      const request = ++this.request
      this.loading = true
      this.error = ''
      try {
        const result = await userApi.getAnnualReview(year || undefined)
        if (request !== this.request) return
        this.review = result
        this.years = result.years
        this.selectedYear = result.year
      } catch (err) {
        if (request === this.request) this.error = err.message || '无法加载年度回顾'
      } finally {
        if (request === this.request) this.loading = false
      }
    }
  }
}
</script>

<style lang="less" scoped>
.annual-page {
  --annual-muted: var(--tc-muted);
  --annual-line: var(--tc-edge);
  --annual-fill: var(--tc-teal);
  --annual-mood: #638375;
  max-width: 1050px;
  padding-block: 42px 64px;
}
.annual-dark {
  --annual-mood: #8db6a4;
}
.summary { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; padding: clamp(18px, 4vw, 32px); background: linear-gradient(90deg,#05283d 12%,#05283df5 46%,#04233830), #042638 url('/images/post/moonlit.webp') 73% center / cover; color: #fdf5e7; border-radius: 18px 18px 4px 4px; margin-bottom: 16px; }
.summary h2 { font: 650 clamp(21px, 3vw, 30px)/1.5 var(--tc-serif); text-wrap: balance; color: inherit; }
.summary p { font-size: 13px; margin-top: 6px; }

.themes { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
.themes span { border: 1px solid var(--annual-line); border-radius: 30px; color: var(--seal); padding: 7px 15px; }
.themes span:first-child { background: var(--seal); color: var(--paper); }
.steps { list-style: none; margin: 14px 0; }
.steps li { padding: 5px 0; }
.steps time { color: var(--seal); font-variant-numeric: tabular-nums; margin-right: 16px; }
.archive { color: var(--seal); }
.ring { width: 146px; height: 146px; margin: 22px auto; border-radius: 50%; display: grid; place-items: center; }
.ring span { display: grid; place-items: center; height: 108px; width: 108px; border-radius: 50%; background: var(--paper); font-size: 22px; }
.annual-charts + .annual-charts { margin-top: 16px; }
.annual-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; margin-bottom: 22px; }
.annual-heading .page-title, .annual-heading .page-subtitle { text-align: left; }
.annual-heading .page-subtitle { margin: 0; }
.annual-heading .el-select { width: 128px; }
.year-totals { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--tc-edge); border-radius: 10px; overflow: hidden; background: var(--tc-paper); margin-bottom: 16px; }
.year-totals .card, .annual-charts .card { transform: none; }
.year-totals .card { padding: 16px 20px; box-shadow: none; border: 0; border-radius: 0; background: none; }
.year-totals .card:nth-child(n+5) { border-top: 1px dashed var(--tc-edge); }
.year-totals dt { color: var(--annual-muted); font-size: 13px; }
.year-totals dd { font-family: var(--tc-serif); color: var(--tc-ink); font-size: clamp(23px, 4vw, 31px); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; font-weight: 700; }
.year-totals dd span { font-size: 13px; color: var(--annual-muted); font-weight: 400; }
.annual-charts { display: grid; grid-template-columns: minmax(0, 1fr) minmax(240px, 0.7fr); gap: 14px; align-items: stretch; }
.annual-charts h2 { font-size: 19px; }
.chart-caption { color: var(--annual-muted); margin: 6px 0 12px; font-size: 13px; }
.month-bars, .mood-bars { list-style: none; display: grid; gap: 8px; margin-block: 12px; }
.month-bars li, .mood-bars li { display: grid; grid-template-columns: 40px minmax(0, 1fr) minmax(20px, auto); align-items: center; gap: 9px; font-size: 13px; }
.month-track { display: block; height: 8px; overflow: hidden; border-radius: 999px; background: var(--annual-line); }
.month-fill { display: block; height: 100%; border-radius: inherit; background: var(--annual-fill); }
.mood-fill { background: var(--annual-mood); }
.month-bars strong, .mood-bars strong { font-variant-numeric: tabular-nums; text-align: right; }
.review-status { padding: 30px 15px; text-align: center; }
.review-status p { margin: 8px 0; }
.review-status .review-links { justify-content: center; }
.review-links { display: flex; gap: 12px; flex-wrap: wrap; }
.review-links a, .review-status a { color: var(--annual-fill); display: inline-flex; align-items: center; min-height: 44px; }
@media (max-width: @screen-sm) {
  .annual-page { padding-block: 28px 48px; }
  .summary { background-position: center, 63% center; background-image: linear-gradient(90deg,#05283de6 0%,#05283dbb 75%,#04263899),url('/images/post/moonlit.webp'); }
  .year-totals .card { padding: 12px; }
  .year-totals .card:nth-child(n+3) { border-top: 1px dashed var(--tc-edge); }
  .year-totals { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .annual-charts { grid-template-columns: minmax(0, 1fr); }
  .annual-charts .card { padding: 14px; }
}
</style>
