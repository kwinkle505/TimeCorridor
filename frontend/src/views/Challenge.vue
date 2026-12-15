<template>
  <div class="challenge-page">
    <div class="container">
      <header class="challenge-header">
        <div>
          <h1 class="page-title">每日挑战</h1>
          <p class="page-subtitle">做一件小事，给今天盖个邮戳。</p>
        </div>
        <router-link class="badges-entry" to="/badges"><AppIcon name="el-icon-star-off" /> 查看我的星光收集册 <AppIcon name="el-icon-right" /></router-link>
      </header>

      <div class="day-book" :class="{ 'has-calendar': progress }">
        <section class="challenge-card">
          <div class="today-info">
            <time :datetime="today">{{ todayDate }}</time>
            <LetterStamp :year="today.slice(0, 4)" />
          </div>
          <h2 class="challenge-title"><AppIcon :name="todayTask.icon" />{{ todayTask.title }}</h2>
          <p class="challenge-desc">{{ todayTask.desc }}</p>
          <div v-if="currentUser">
            <p v-if="error" class="challenge-error" role="alert">
              {{ error }} <el-button link @click="loadProgress">重试</el-button>
            </p>
            <el-input
              v-if="!isCheckedIn"
              v-model="noteText"
              type="textarea"
              :rows="3"
              placeholder="写下今天的打卡内容…"
              aria-label="今天的打卡内容"
              aria-describedby="note-requirement"
              class="note-input"
              maxlength="500"
              show-word-limit
            />
            <div v-if="isCheckedIn && todayNote" class="today-note">
              <p class="note-label">今日打卡内容</p>
              <p class="note-content">{{ todayNote }}</p>
            </div>
            <div class="checkin-actions">
              <small v-if="!isCheckedIn" id="note-requirement">至少写 5 个字</small>
              <el-button
                type="primary"
                size="large"
                :disabled="isCheckedIn || !canCheckIn || loading || !progress"
                :loading="submitting"
                @click="handleCheckIn"
                class="checkin-btn"
                :class="{ complete: isCheckedIn }"
              >
                {{ isCheckedIn ? '✓ 已完成' : '完成挑战' }}
              </el-button>
            </div>
          </div>
          <div v-else class="auth-tip-small">
            <AppIcon name="el-icon-lock" />
            <span>登录后可以完成今日挑战并打卡</span>
            <el-button link @click="$router.push('/login')">去登录</el-button>
          </div>
        </section>

        <section v-if="progress" class="calendar-section">
          <div class="streak-info">
            <span>连续打卡 <strong>{{ progress.currentStreak }}</strong> 天</span>
            <span>最长 {{ progress.longestStreak }} 天</span>
          </div>
          <div class="calendar-toolbar">
            <el-button size="small" icon="el-icon-arrow-left" aria-label="上个月" @click="changeMonth(-1)" />
            <h2 class="section-title">{{ monthLabel }}打卡日历</h2>
            <el-button size="small" icon="el-icon-arrow-right" aria-label="下个月" :disabled="isCurrentMonth" @click="changeMonth(1)" />
          </div>
          <div class="calendar-grid">
            <span v-for="day in weekdays" :key="day" class="weekday">{{ day }}</span>
            <template v-for="day in calendarDays" :key="day.date || day.key">
              <span v-if="!day.date" />
              <button v-else type="button" class="calendar-day" :disabled="!day.record"
                :class="{ checked: day.record, today: day.date === today, selected: day.date === selectedDate }"
                :aria-label="day.date + (day.record ? '，查看打卡记录' : '，未打卡')"
                :aria-pressed="day.record ? String(day.date === selectedDate) : null"
                @click="selectedDate = day.date">
                <span>{{ day.day }}</span>
                <span v-if="day.record" class="day-check" aria-hidden="true">✓</span>
              </button>
            </template>
          </div>
          <div v-if="selectedRecord" class="calendar-note" aria-live="polite">
            <h3>{{ selectedRecord.date }} 打卡</h3>
            <p>{{ selectedRecord.content }}</p>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script>
import { mapState, mapActions, mapGetters } from 'vuex'
import { formatDate } from '@/utils/helpers'
import LetterStamp from '@/components/letter/LetterStamp.vue'

export default {
  name: 'Challenge',
  components: { LetterStamp },
  data() {
    return {
      noteText: '',
      submitting: false,
      error: '',
      displayedMonth: '',
      selectedDate: '',
      weekdays: ['日', '一', '二', '三', '四', '五', '六'],
      weekTasks: [
        { day: 1, icon: 'el-icon-message', title: '写一句感谢自己的话', desc: '今天你最想感谢自己的一件事是什么？把它写下来。' },
        { day: 2, icon: 'el-icon-sunny', title: '回忆一件今天让你笑的事', desc: '哪怕只是一个微笑的瞬间，也值得被记住。' },
        { day: 3, icon: 'el-icon-chat-dot-round', title: '给一个陌生人留一句鼓励', desc: '去留言墙，给素未谋面的陌生人一句温暖。' },
        { day: 4, icon: 'el-icon-edit-outline', title: '写下明天想做的一件小事', desc: '小到「喝一杯喜欢的奶茶」也可以。' },
        { day: 5, icon: 'el-icon-reading', title: '翻一条旧留言，重新感受它', desc: '去故事墙或留言墙，找一条旧内容再看一遍。' },
        { day: 6, icon: 'el-icon-postcard', title: '给未来的自己写一句叮咛', desc: '一句话就好，寄给十年后的你。' },
        { day: 0, icon: 'el-icon-star-off', title: '总结本周最温暖的瞬间', desc: '回顾这一周，哪一刻让你觉得「活着真好」？' }
      ]
    }
  },
  mounted() {
    this.loadProgress()
    window.addEventListener('focus', this.loadProgress)
  },
  beforeUnmount() {
    window.removeEventListener('focus', this.loadProgress)
  },
  computed: {
    ...mapGetters('auth', ['isLoggedIn']),
    ...mapState('challenge', ['records', 'progress', 'loading']),
    currentUser() { return this.isLoggedIn ? this.$store.state.auth.user : null },
    today() { return this.progress?.today || formatDate(new Date(), 'YYYY-MM-DD') },
    todayDate() { return formatDate(this.today + 'T00:00:00', 'YYYY年MM月DD日') },
    canCheckIn() { return this.noteText.trim().length >= 5 },
    isCheckedIn() { return !!this.progress?.checkedInToday },
    todayNote() { return this.recordsByDate.get(this.today)?.content || '' },
    selectedRecord() { return this.recordsByDate.get(this.selectedDate) },
    month() { return this.displayedMonth || this.today.slice(0, 7) },
    monthLabel() { return formatDate(this.month + '-01T00:00:00', 'YYYY年MM月') },
    isCurrentMonth() { return this.month >= this.today.slice(0, 7) },
    todayTask() {
      const day = new Date(this.today + 'T00:00:00').getDay()
      return this.weekTasks.find(task => task.day === day)
    },
    recordsByDate() {
      const dates = new Map()
      for (const record of this.records) {
        if (!dates.has(record.date)) dates.set(record.date, record)
      }
      return dates
    },
    calendarDays() {
      const first = new Date(this.month + '-01T00:00:00')
      const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
      const days = Array.from({ length: first.getDay() }, (_, index) => ({ key: 'empty-' + index }))
      for (let day = 1; day <= count; day++) {
        const date = this.month + '-' + String(day).padStart(2, '0')
        days.push({ date, day, record: this.recordsByDate.get(date) })
      }
      return days
    }
  },
  methods: {
    ...mapActions('challenge', ['checkIn', 'initData']),
    async loadProgress() {
      if (this.loading || this.submitting) return
      this.error = ''
      try {
        await this.initData()
      } catch (err) {
        this.error = err.message || '无法加载打卡记录'
      }
    },
    changeMonth(delta) {
      if (delta > 0 && this.isCurrentMonth) return
      const month = new Date(this.month + '-01T00:00:00')
      month.setMonth(month.getMonth() + delta)
      this.displayedMonth = formatDate(month, 'YYYY-MM')
      this.selectedDate = ''
    },
    async handleCheckIn() {
      if (this.submitting || this.loading || !this.progress || !this.canCheckIn || this.isCheckedIn) return
      this.submitting = true
      try {
        const { today, currentStreak } = await this.checkIn(this.noteText.trim())
        this.noteText = ''
        this.selectedDate = today
        this.displayedMonth = ''
        this.$message.success(`打卡成功，已连续打卡 ${currentStreak} 天`)
      } catch (err) {
        this.$message.error(err.message || '打卡失败，请重试')
      } finally {
        this.submitting = false
      }
    }
  }
}
</script>

<style lang="less" scoped>
.challenge-page { padding-block: clamp(28px, 4.5vw, 56px) 72px; color: var(--tc-ink); }
.challenge-page .container { max-width: 1080px; }
.challenge-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 28px; }
.challenge-header .page-title, .challenge-header .page-subtitle { text-align: left; }
.challenge-header .page-subtitle { margin-bottom: 0; }
.badges-entry { display: inline-flex; align-items: center; gap: 6px; min-height: 42px; font-size: 15px; }
.badges-entry .app-icon:first-child { color: var(--seal); font-size: 19px; }
.badges-entry:hover { text-decoration: underline; text-underline-offset: 5px; }
.day-book {
  display: grid;
  background: var(--tc-paper);
  border-radius: 10px;
  border: 1px solid var(--tc-edge);
  box-shadow: 0 3px var(--tc-paper), 0 4px var(--tc-edge), 0 14px 28px #193d3810;
}
.day-book.has-calendar { grid-template-columns: 1.12fr 1fr; }
.challenge-card, .calendar-section { padding: clamp(22px, 3vw, 36px); min-width: 0; }
.calendar-section { border-left: 1px dashed var(--tc-edge); background: color-mix(in srgb, var(--tc-teal) 3%, transparent); }
.today-info, .streak-info, .checkin-actions, .calendar-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
.today-info { font: 16px/1.5 Georgia, var(--tc-serif); color: var(--seal); }
.today-info .letter-stamp { width: min(38%, 126px); }
.challenge-title { font: 600 clamp(20px, 2.2vw, 25px)/1.65 var(--tc-serif); margin: 20px 0 8px; }
.challenge-title .app-icon { margin-right: 9px; color: var(--tc-teal); font-size: .9em; }
.challenge-desc { font-size: 15px; color: var(--tc-muted); margin-bottom: 22px; line-height: 1.8; }
.challenge-error { color: var(--seal); margin-bottom: 12px; }
.note-input :deep(.el-textarea__inner) { resize: vertical; padding: 12px 14px 24px; font: 17px/1.95 var(--tc-serif); }
.checkin-actions { margin-top: 16px; }
.checkin-actions small, .note-label { font-size: 13px; color: var(--tc-muted); }
.checkin-btn { min-height: 44px; padding-inline: 24px; }
.checkin-btn.complete { color: var(--tc-teal); background: transparent; border: 1px solid currentColor; }
.streak-info { color: var(--tc-muted); margin-bottom: 14px; padding-bottom: 14px; border-bottom: 1px solid var(--tc-edge); font-size: 14px; }
.streak-info strong { color: var(--seal); font: 600 24px/1.5 Georgia, serif; }
.calendar-toolbar { margin-bottom: 14px; flex-wrap: nowrap; }
.calendar-toolbar .el-button { border-radius: 50%; min-width: 36px; min-height: 36px; font-size: 14px; }
.section-title { font: 600 clamp(16px, 1.9vw, 20px)/1.5 var(--tc-serif); text-align: center; }
.calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.weekday { text-align: center; color: var(--tc-muted); padding-bottom: 5px; font-size: 13px; }
.weekday:first-child, .weekday:nth-child(7) { color: var(--seal); }
.calendar-day {
  min-width: 0;
  min-height: 42px;
  padding: 0;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--tc-muted);
  position: relative;
  font: 16px Georgia, serif;
}
.calendar-day:enabled { cursor: pointer; }
.calendar-day.checked { background: var(--tc-teal); color: var(--tc-on-teal); }
.calendar-day.today { border-color: var(--seal); font-weight: 600; }
.calendar-day.selected, .calendar-day.checked:hover { outline: 2px solid var(--seal); outline-offset: 1px; }
.day-check { position: absolute; bottom: 0; right: 3px; font-size: 11px; }
.calendar-note, .today-note { margin-top: 18px; padding-top: 16px; border-top: 1px dashed var(--tc-edge); }
.calendar-note h3 { font-size: 15px; color: var(--tc-teal); }
.calendar-note p, .note-content { margin-top: 8px; overflow-wrap: anywhere; white-space: pre-wrap; font: 17px/1.9 var(--tc-serif); }
@media (max-width: @screen-sm) {
  .day-book.has-calendar { grid-template-columns: minmax(0, 1fr); }
  .challenge-header { gap: 6px; margin-bottom: 16px; }
  .challenge-card { padding: 18px; }
  .challenge-title { margin-top: 12px; }
  .calendar-section { padding: 16px 12px; border: 0; border-top: 1px dashed var(--tc-edge); }
  .calendar-grid { gap: 4px; }
}
</style>
