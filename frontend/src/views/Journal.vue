<template>
  <div class="container journal-page" :class="{ 'journal-dark': darkMode }">
    <header class="journal-heading">
      <img src="/images/post/diary.webp" width="112" height="96" alt="" />
      <div class="title-group">
        <h1 class="page-title">情绪日记</h1>
        <p class="page-subtitle">点选日期写日记，也可以按心情找回某一天。</p>
      </div>
      <el-button type="primary" :disabled="loading || !today" icon="el-icon-edit-outline" @click="openToday">写今天的日记</el-button>
    </header>

    <div class="journal-layout">
      <section class="journal-calendar" aria-label="情绪日历">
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
              <small v-else-if="day.date === today">今天</small>
            </button>
          </template>
        </div>
      </section>

      <section class="monthly-summary" aria-labelledby="monthly-title">
        <h2 id="monthly-title">心情分布</h2>
        <p v-if="!loading && !error" class="summary-caption">{{ monthLabel }} · 记录了 <strong>{{ entries.length }}</strong> 天</p>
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
        <div v-else-if="!loading && !error" class="empty-month">
          <svg viewBox="0 0 186 72" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">
            <circle cx="126" cy="28" r="11" fill="var(--seal)" stroke="none" opacity=".58" />
            <path d="M5 44Q23 39 38 42T76 42T118 42T181 43M57 41l11-10 8 2 10-4 22 12M140 43l13-9 18 7" />
            <path d="M58 18q6-2 9 3 4-7 11-7M39 24q4-1 7 2 2-4 6-5M19 50h28m17 2h19m16-4h47m-42 6h10m4 0h18m-17 6h7m14-9h24M49 60h19" />
          </svg>
          <p>挑一个日期，写下当时的心情。</p>
        </div>
        <div v-if="selectedMood && !loading && !error" class="matching-days">
          <p role="status">{{ moodLabel(selectedMood) }}的日子 · 点日期查看</p>
          <button v-for="entry in matches" :key="entry.id" type="button" @click="openEntry(entry.entry_date)">{{ Number(entry.entry_date.slice(-2)) }} 日</button>
        </div>
        <router-link class="review-link" :to="{ name: 'AnnualReview' }">查看年度回顾 <AppIcon name="el-icon-right" /></router-link>
      </section>
    </div>

    <el-dialog v-model="editorOpen" :title="draft.id ? '编辑情绪日记' : '写一篇情绪日记'"
      width="min(600px, 94vw)" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
      <el-form label-position="top" class="journal-editor" @submit.prevent="saveEntry">
        <el-form-item label="日期">
          <el-date-picker v-model="draft.date" type="date" value-format="YYYY-MM-DD" :clearable="false"
            :disabled="saving" :disabled-date="isJournalDateDisabled" aria-label="日记日期" />
        </el-form-item>
        <el-form-item label="你当时的心情">
          <el-radio-group v-model="draft.mood" class="journal-moods" :disabled="saving">
            <el-radio v-for="mood in moods" :key="mood.value" :value="mood.value" :class="'mood-' + mood.value">{{ mood.label }}</el-radio>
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
  max-width: 1080px;
  padding-block: clamp(26px, 4vw, 48px) 72px;
  color: var(--tc-ink);
}
.journal-heading { display: flex; align-items: center; gap: 16px 20px; flex-wrap: wrap; margin-bottom: 28px; }
.journal-heading img { width: clamp(72px, 10vw, 112px); height: auto; object-fit: contain; }
.title-group { flex: 1 1 275px; }
.title-group .page-title, .title-group .page-subtitle { text-align: left; }
.title-group .page-subtitle { margin: 0; }
.journal-heading .el-button { min-height: 44px; padding-inline: 18px; }
.journal-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(245px, .45fr);
  background: var(--tc-paper);
  border: 1px solid var(--tc-edge);
  border-radius: 10px;
  box-shadow: 0 3px var(--tc-paper), 0 4px var(--tc-edge), 0 14px 28px #193d3810;
}
.journal-calendar, .monthly-summary { padding: clamp(20px, 3.3vw, 38px); }
.monthly-summary {
  display: flex;
  flex-direction: column;
  border-left: 1px dashed var(--tc-edge);
  background: color-mix(in srgb, var(--tc-teal) 3%, transparent);
}
.calendar-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 18px; }
.calendar-toolbar h2, .monthly-summary h2 { font: 600 21px/40px var(--tc-serif); color: var(--tc-ink); letter-spacing: .04em; }
.calendar-toolbar .el-button { min-width: 40px; min-height: 40px; padding: 8px; border-radius: 50%; font-size: 15px; }
.journal-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 7px; }
.weekday { text-align: center; color: var(--tc-muted); font-size: 13px; padding: 2px 0 12px; border-bottom: 1px solid var(--tc-edge); }
.weekday:first-child, .weekday:nth-child(7) { color: var(--seal); }
.journal-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 58px;
  min-width: 0;
  gap: 2px;
  padding: 4px 0;
  border: 1px solid transparent;
  border-radius: 9px;
  color: var(--mood-ink, var(--tc-ink));
  background: var(--mood-bg, transparent);
  font: 17px/1.18 Georgia, var(--tc-serif);
  font-variant-numeric: lining-nums;
}
.journal-day small { font: 12px/1.4 @font-family-cn; }
.journal-day:enabled { cursor: pointer; }
.journal-day:disabled { opacity: .42; }
.journal-day:enabled:hover { border-color: var(--mood-ink, var(--tc-teal)); }
.journal-day.is-today {
  color: var(--mood-ink, var(--seal));
  border-color: var(--mood-ink, var(--seal));
  background: var(--mood-bg, color-mix(in srgb, var(--seal) 5%, transparent));
  font-weight: bold;
}
.mood-happy { --mood-bg: #f5e4b8; --mood-ink: #684b15; }
.mood-calm { --mood-bg: #d2e8de; --mood-ink: #215645; }
.mood-confused { --mood-bg: #e9e2f0; --mood-ink: #4d3868; }
.mood-sad { --mood-bg: #d7e6ef; --mood-ink: #274860; }
.mood-anxious { --mood-bg: #f4e1ce; --mood-ink: #793f25; }
.mood-angry { --mood-bg: #f2ceca; --mood-ink: #802e2c; }
.journal-dark .journal-day[class*="mood-"] { background: color-mix(in srgb, var(--mood-bg) 85%, var(--tc-ink)); }
.monthly-summary p { color: var(--tc-muted); font-size: 14px; }
.summary-caption { margin: 4px 0 20px; }
.summary-caption strong { color: var(--tc-teal); font: 600 20px Georgia, serif; }
.empty-month { text-align: center; padding: 16px 0 32px; margin: auto 0; }
.empty-month svg { display: block; width: min(100%, 186px); margin: 0 auto 8px; color: var(--tc-teal); }
.mood-tally { list-style: none; display: grid; gap: 2px; margin: 16px 0; }
.mood-band { display: flex; height: 12px; gap: 2px; border-radius: 6px; overflow: hidden; }
.mood-band span { background: var(--mood-bg); }
.mood-filter, .matching-days button, .calendar-tools button {
  color: inherit; background: transparent; cursor: pointer; padding: 5px 7px; font: inherit;
  border: 1px solid transparent; border-radius: 7px; min-height: 42px;
}
.mood-filter { display: flex; width: 100%; justify-content: space-between; align-items: center; font-size: 14px; }
.mood-filter:hover, .mood-filter[aria-pressed=true], .matching-days button { border-color: var(--tc-teal); }
.journal-day.is-match { box-shadow: inset 0 0 0 2px var(--mood-ink); }
.calendar-tools { display: flex; flex-wrap: wrap; justify-content: center; }
.matching-days { margin-bottom: 16px; }
.matching-days p { margin-bottom: 8px; }
.matching-days button, .calendar-tools button { font-size: 14px; color: var(--tc-teal); margin: 0 5px 5px 0; }
.matching-days button { min-width: 44px; }
.mood-chip { border-radius: 7px; background: var(--mood-bg); color: var(--mood-ink); padding: 2px 9px; }
.review-link { display: flex; align-items: center; justify-content: space-between; border-top: 1px solid var(--tc-edge); margin-top: auto; padding-top: 14px; min-height: 44px; color: var(--tc-teal); font-size: 15px; }
.review-link:hover, .calendar-tools button:hover { text-decoration: underline; text-underline-offset: 4px; }
.journal-status { padding: 18px 0; text-align: center; }
.journal-moods, .editor-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.journal-moods .el-radio { margin: 0; padding: 8px; border-radius: 8px; min-height: 38px; }
.journal-moods .el-radio.is-checked { background: var(--mood-bg); --el-color-primary: var(--mood-ink); }
.journal-moods .is-checked :deep(.el-radio__label) { color: var(--mood-ink); }
.journal-editor :deep(.el-textarea__inner) { font: 17px/1.95 var(--tc-serif); padding: 14px 18px 20px; }
.editor-actions { justify-content: flex-end; }
.editor-actions .el-button { margin-left: 0; min-height: 40px; }
.editor-error { color: var(--el-color-danger); margin-bottom: 10px; }
@media (max-width: @screen-sm) {
  .journal-heading { gap: 14px 10px; margin-bottom: 20px; }
  .title-group { flex-basis: 190px; }
  .journal-layout { grid-template-columns: minmax(0, 1fr); }
  .journal-calendar, .monthly-summary { padding: 16px; }
  .monthly-summary { border-left: 0; border-top: 1px dashed var(--tc-edge); }
  .journal-days { gap: 4px; }
  .journal-day { min-height: 48px; font-size: 16px; }
  .journal-day small { font-size: 11px; }
  .calendar-toolbar { margin-bottom: 8px; }
  .empty-month { padding: 0 0 18px; text-align: left; }
  .empty-month svg { display: none; }
}
@media (max-width: 500px) {
  .journal-heading .el-button { width: 100%; }
  .journal-heading .page-title { margin-bottom: 4px; }
  .journal-calendar { padding-inline: 9px; }
  .journal-days { gap: 3px; }
  .editor-actions { gap: 6px; }
  .editor-actions .el-button { padding-inline: 9px; }
}
</style>
