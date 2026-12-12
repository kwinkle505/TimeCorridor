<template>
  <div class="container journal-page" :class="{ 'journal-dark': darkMode }">
    <header class="journal-heading">
      <div>
        <h1 class="page-title">情绪日记</h1>
        <p class="page-subtitle">点选日期写日记，也可以按心情找回某一天。</p>
      </div>
      <el-button type="primary" :disabled="loading || !today" icon="el-icon-edit-outline" @click="openToday">写今天的日记</el-button>
    </header>

    <div class="journal-layout">
      <section class="journal-calendar card" aria-label="情绪日历">
        <div class="calendar-toolbar">
          <el-button icon="el-icon-arrow-left" size="small" aria-label="上个月" :disabled="loading || !month" @click="moveMonth(-1)" />
          <h2>{{ monthLabel || '月历' }}</h2>
          <el-button icon="el-icon-arrow-right" size="small" aria-label="下个月" :disabled="loading || !today || month >= today.slice(0, 7)" @click="moveMonth(1)" />
        </div>
        <div v-if="!loading && !error && (month !== today.slice(0, 7) || selectedMood)" class="calendar-tools">
          <button v-if="month !== today.slice(0, 7)" type="button" @click="loadMonth()">回到本月</button>
          <button v-if="selectedMood" type="button" @click="selectedMood = ''">清除筛选 · {{ moodLabel(selectedMood) }}</button>
        </div>
        <p v-if="loading" class="journal-status" role="status">正在加载日记…</p>
        <div v-else-if="error" class="journal-status" role="alert">
          <p>{{ error }}</p>
          <el-button size="small" @click="loadMonth(requestedMonth)">重试</el-button>
        </div>
        <div v-else class="journal-days">
          <span v-for="day in weekdays" :key="day" class="weekday">{{ day }}</span>
          <template v-for="day in calendarDays" :key="day.date || day.key">
            <span v-if="!day.date" />
            <button v-else type="button" class="journal-day"
              :class="[day.entry ? 'mood-' + day.entry.mood : '', { 'is-today': day.date === today, 'is-match': selectedMood && day.entry?.mood === selectedMood }]"
              :disabled="day.date > today" :aria-current="day.date === today ? 'date' : null"
              :aria-label="day.date + (day.entry ? '，' + moodLabel(day.entry.mood) + '，查看日记' : '，写日记')"
              @click="openEntry(day.date)">
              <span>{{ day.number }}</span>
              <small v-if="day.entry">{{ moodLabel(day.entry.mood) }}</small>
            </button>
          </template>
        </div>
      </section>

      <section class="monthly-summary card" aria-labelledby="monthly-title">
        <h2 id="monthly-title">心情分布</h2>
        <p v-if="!loading && !error" class="summary-caption">{{ monthLabel }} · 记录了 {{ entries.length }} 天</p>
        <div v-if="!loading && !error && entries.length" class="mood-band" aria-hidden="true">
          <span v-for="mood in activeMoods" :key="mood.value" :class="'mood-' + mood.value" :style="{ flex: mood.count }" />
        </div>
        <ul v-if="!loading && !error && entries.length" class="mood-tally">
          <li v-for="mood in activeMoods" :key="mood.value">
            <button type="button" class="mood-filter" :aria-pressed="selectedMood === mood.value"
              @click="selectedMood = selectedMood === mood.value ? '' : mood.value">
              <span class="mood-chip" :class="'mood-' + mood.value">{{ mood.label }}</span>
              <strong>{{ mood.count }} 天</strong>
            </button>
          </li>
        </ul>
        <p v-else-if="!loading && !error">挑一个日期，写下当时的心情。</p>
        <div v-if="selectedMood && !loading && !error" class="matching-days">
          <p role="status">{{ moodLabel(selectedMood) }}的日子 · 点日期查看</p>
          <button v-for="entry in matches" :key="entry.id" type="button" @click="openEntry(entry.entry_date)">{{ Number(entry.entry_date.slice(-2)) }} 日</button>
        </div>
        <router-link class="review-link" :to="{ name: 'AnnualReview' }">查看年度回顾 <AppIcon name="el-icon-right" /></router-link>
      </section>
    </div>

    <el-dialog v-model="editorOpen" :title="draft.id ? '编辑情绪日记' : '写一篇情绪日记'"
      width="min(600px, 94vw)" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
      <el-form label-position="top" @submit.prevent="saveEntry">
        <el-form-item label="日期">
          <el-date-picker v-model="draft.date" type="date" value-format="YYYY-MM-DD" :clearable="false"
            :disabled="saving" :disabled-date="isJournalDateDisabled" aria-label="日记日期" />
        </el-form-item>
        <el-form-item label="你当时的心情">
          <el-radio-group v-model="draft.mood" class="journal-moods" :disabled="saving">
            <el-radio v-for="mood in moods" :key="mood.value" :value="mood.value">{{ mood.label }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="正文">
          <el-input v-model="draft.content" aria-label="日记正文" type="textarea" :rows="7" maxlength="5000" show-word-limit
            :disabled="saving" placeholder="发生了什么？你想记下怎样的感受？" />
        </el-form-item>
        <p v-if="editorError" class="editor-error" role="alert">{{ editorError }}</p>
        <div class="editor-actions">
          <el-button v-if="draft.id" type="danger" plain :disabled="saving" @click="removeEntry">删除日记</el-button>
          <el-button :disabled="saving" @click="editorOpen = false">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="saving" :disabled="!canSave">保存日记</el-button>
        </div>
      </el-form>
    </el-dialog>
  </div>
</template>

<script>
import { mapState } from 'vuex'
import { journalApi } from '@/api'
import { formatDate } from '@/utils/helpers'

const emptyDraft = date => ({ id: null, date, mood: '', content: '' })

export default {
  name: 'Journal',
  data() {
    return {
      selectedMood: '', month: '', requestedMonth: undefined, today: '', entries: [], moods: [], loading: true, error: '', request: 0,
      editorOpen: false, draft: emptyDraft(''), saving: false, editorError: '',
      weekdays: ['日', '一', '二', '三', '四', '五', '六']
    }
  },
  computed: {
    ...mapState('settings', ['darkMode']),
    monthLabel() {
      return this.month ? formatDate(this.month + '-01T00:00:00', 'YYYY年MM月') : ''
    },
    activeMoods() {
      const counts = new Map()
      for (const entry of this.entries) counts.set(entry.mood, (counts.get(entry.mood) || 0) + 1)
      return this.moods.filter(mood => counts.has(mood.value)).map(mood => ({ ...mood, count: counts.get(mood.value) }))
    },
    matches() {
      return this.entries.filter(entry => entry.mood === this.selectedMood)
    },
    byDate() {
      return new Map(this.entries.map(entry => [entry.entry_date, entry]))
    },
    calendarDays() {
      if (!this.month) return []
      const first = new Date(this.month + '-01T00:00:00')
      const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
      const days = Array.from({ length: first.getDay() }, (_, i) => ({ key: 'empty-' + i }))
      for (let number = 1; number <= count; number++) {
        const date = this.month + '-' + String(number).padStart(2, '0')
        days.push({ number, date, entry: this.byDate.get(date) })
      }
      return days
    },
    canSave() {
      return !!(this.draft.date && this.draft.mood && this.draft.content.trim())
    }
  },
  async mounted() {
    const day = this.$route.query.day
    if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
      if (await this.loadMonth(day.slice(0, 7)) && this.byDate.has(day)) this.openEntry(day)
    } else {
      this.loadMonth()
    }
  },
  methods: {
    isJournalDateDisabled(date) {
      return formatDate(date, 'YYYY-MM-DD') > this.today
    },
    moodLabel(value) {
      return this.moods.find(mood => mood.value === value)?.label || ''
    },
    async loadMonth(month) {
      const request = ++this.request
      this.requestedMonth = month
      this.loading = true
      this.error = ''
      try {
        const data = await journalApi.getMonth(month)
        if (this.request !== request) return false
        if (data.month !== this.month || !data.entries.some(entry => entry.mood === this.selectedMood)) this.selectedMood = ''
        this.month = data.month
        this.today = data.today
        this.entries = data.entries
        this.moods = data.moods
        return true
      } catch (err) {
        if (this.request === request) this.error = err.message || '无法加载日记'
        return false
      } finally {
        if (this.request === request) this.loading = false
      }
    },
    moveMonth(delta) {
      const date = new Date(this.month + '-01T00:00:00')
      date.setMonth(date.getMonth() + delta)
      this.loadMonth(formatDate(date, 'YYYY-MM'))
    },
    async openToday() {
      const currentMonth = this.today.slice(0, 7)
      if ((this.month !== currentMonth || this.error) && !await this.loadMonth(currentMonth)) return
      this.openEntry(this.today)
    },
    openEntry(date) {
      if (date > this.today) return
      const entry = this.byDate.get(date)
      this.draft = entry ? { id: entry.id, date, mood: entry.mood, content: entry.content } : emptyDraft(date)
      this.editorError = ''
      this.editorOpen = true
    },
    async saveEntry() {
      if (this.saving || !this.canSave) return
      this.saving = true
      this.editorError = ''
      try {
        const { id, ...fields } = this.draft
        const entry = id ? await journalApi.updateEntry(id, fields) : await journalApi.createEntry(fields)
        this.editorOpen = false
        await this.loadMonth(entry.entry_date.slice(0, 7))
        this.$message.success('日记已保存')
      } catch (err) {
        this.editorError = err.message || '无法保存日记'
      } finally {
        this.saving = false
      }
    },
    async removeEntry() {
      if (this.saving || !this.draft.id) return
      try {
        await this.$confirm('这篇日记将永久删除。', '删除日记', {
          confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning'
        })
      } catch {
        return
      }
      this.saving = true
      this.editorError = ''
      try {
        await journalApi.deleteEntry(this.draft.id)
        this.editorOpen = false
        await this.loadMonth(this.month)
        this.$message.success('日记已删除')
      } catch (err) {
        this.editorError = err.message || '无法删除日记'
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style lang="less" scoped>
.journal-page {
  --journal-cell: #f8f4ef;
  --journal-ink: #392a22;
  --journal-muted: #665a4f;
  --journal-line: #e6d9cc;
  --journal-accent: #964b34;
  max-width: 1050px;
  padding-block: 42px 64px;
}
.journal-dark {
  --journal-cell: #272f3b;
  --journal-ink: #f1e5d9;
  --journal-muted: #c7bbae;
  --journal-line: #45505e;
  --journal-accent: #f0b095;
}
.journal-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; margin-bottom: 22px; }
.journal-heading .page-title, .journal-heading .page-subtitle { text-align: left; }
.journal-heading .page-subtitle { margin: 0; }
.journal-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 0.42fr); gap: 16px; align-items: start; }
.journal-layout .card { transform: none; }
.calendar-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
.calendar-toolbar h2, .monthly-summary h2 { font-size: 20px; }
.calendar-toolbar .el-button { min-width: 40px; min-height: 40px; padding: 8px; }
.journal-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.weekday { text-align: center; color: var(--journal-muted); font-size: 13px; }
.journal-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 49px;
  min-width: 0;
  gap: 2px;
  padding: 3px 1px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--mood-bg, var(--journal-cell));
  color: var(--mood-ink, var(--journal-ink));
  font: inherit;
  font-size: 14px;
  line-height: 1.25;
}
.journal-day small { font-size: 11px; }
.journal-day:enabled { cursor: pointer; }
.journal-day:enabled:hover, .journal-day.is-today { border-color: var(--journal-accent); }
.journal-day:disabled { opacity: 0.44; }
.mood-happy { --mood-bg: #f5e5be; --mood-ink: #67470b; }
.mood-calm { --mood-bg: #dfeadf; --mood-ink: #284d39; }
.mood-confused { --mood-bg: #e9e2f0; --mood-ink: #4d3868; }
.mood-sad { --mood-bg: #e0e9f4; --mood-ink: #344d6b; }
.mood-anxious { --mood-bg: #f5e4d6; --mood-ink: #793f25; }
.mood-angry { --mood-bg: #f5dbd9; --mood-ink: #802e2c; }
.summary-caption, .monthly-summary p { margin: 8px 0; color: var(--journal-muted); font-size: 14px; }
.mood-tally { list-style: none; margin: 12px 0; }
.mood-band { display: flex; height: 12px; gap: 2px; border-radius: 6px; overflow: hidden; }
.mood-band span { background: var(--mood-bg); }
.mood-filter, .matching-days button, .calendar-tools button {
  font: inherit; color: inherit; background: transparent; cursor: pointer; padding: 6px;
  border: 1px solid transparent; border-radius: 9px; min-height: 42px;
}
.mood-filter { display: flex; width: 100%; justify-content: space-between; align-items: center; font-size: 14px; }
.mood-filter:hover, .mood-filter[aria-pressed=true], .matching-days button { border-color: var(--journal-accent); }
.journal-day.is-match { box-shadow: inset 0 0 0 2px var(--mood-ink); }
.calendar-tools { display: flex; flex-wrap: wrap; justify-content: center; }
.matching-days button, .calendar-tools button { font-size: 14px; color: var(--journal-accent); margin: 0 5px 5px 0; }
.matching-days button { min-width: 44px; }
.mood-chip { border-radius: 7px; background: var(--mood-bg); color: var(--mood-ink); padding: 2px 9px; }
.review-link { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; color: var(--journal-accent); }
.journal-status { padding: 18px 0; text-align: center; }
.journal-moods, .editor-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.journal-moods .el-radio { margin: 0; padding: 8px 9px; }
.editor-actions { justify-content: flex-end; }
.editor-actions .el-button { margin-left: 0; }
.editor-error { color: @danger-color; margin-bottom: 10px; }
@media (max-width: @screen-sm) {
  .journal-page { padding-block: 28px 50px; }
  .journal-layout { grid-template-columns: minmax(0, 1fr); }
  .journal-calendar, .monthly-summary { padding: 13px; }
  .journal-days { gap: 4px; }
}
</style>
