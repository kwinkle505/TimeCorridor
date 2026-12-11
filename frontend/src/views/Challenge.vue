<template>
  <div class="challenge-page">
    <div class="container">
      <h1 class="page-title">🌟 今日挑战 · 用一分钟治愈自己</h1>
      <p class="page-subtitle">每天一个小任务，让生活更有仪式感</p>

      <div class="challenge-header">
        <div class="today-info">{{ todayDate }}</div>
        <div v-if="progress" class="streak-info">
          连续打卡 <strong>{{ progress.currentStreak }}</strong> 天
          <span class="streak-best">最长 {{ progress.longestStreak }} 天</span>
        </div>
      </div>

      <div class="challenge-card card">
        <div class="challenge-icon">{{ todayTask.icon }}</div>
        <h3 class="challenge-title">{{ todayTask.title }}</h3>
        <p class="challenge-desc">{{ todayTask.desc }}</p>
        <div v-if="currentUser">
          <p v-if="error" class="challenge-error" role="alert">
            {{ error }} <el-button type="text" @click="loadProgress">重试</el-button>
          </p>
          <el-input
            v-if="!isCheckedIn"
            v-model="noteText"
            type="textarea"
            :rows="3"
            placeholder="写下今天的打卡内容…"
            class="note-input"
            maxlength="500"
            show-word-limit
          />
          <div v-if="isCheckedIn && todayNote" class="today-note">
            <p class="note-label">今日打卡内容：</p>
            <p class="note-content">{{ todayNote }}</p>
          </div>
          <el-button
            :type="isCheckedIn ? 'success' : 'primary'"
            size="large"
            :disabled="isCheckedIn || !canCheckIn || loading || !progress"
            :loading="submitting"
            @click="handleCheckIn"
            class="checkin-btn"
          >
            {{ isCheckedIn ? '🎉 已完成' : (canCheckIn ? '✅ 完成挑战' : '写点什么再打卡吧 (至少5个字)') }}
          </el-button>
        </div>
        <div v-else class="auth-tip-small">
          <i class="el-icon-lock" />
          <span>登录后可以完成今日挑战并打卡</span>
          <el-button type="text" @click="$router.push('/login')">去登录</el-button>
        </div>
      </div>

      <div v-if="progress" class="calendar-section">
        <div class="calendar-toolbar">
          <el-button size="small" icon="el-icon-arrow-left" aria-label="上个月" @click="changeMonth(-1)" />
          <h3 class="section-title">{{ monthLabel }}打卡日历</h3>
          <el-button size="small" icon="el-icon-arrow-right" aria-label="下个月" :disabled="isCurrentMonth" @click="changeMonth(1)" />
        </div>
        <div class="calendar-grid">
          <span v-for="day in weekdays" :key="day" class="weekday">{{ day }}</span>
          <template v-for="day in calendarDays">
            <span v-if="!day.date" :key="day.key" />
            <button v-else :key="day.date" type="button" class="calendar-day" :disabled="!day.record"
              :class="{ checked: day.record, today: day.date === today, selected: day.date === selectedDate }"
              :aria-label="day.date + (day.record ? '，查看打卡记录' : '，未打卡')"
              :aria-pressed="day.record ? String(day.date === selectedDate) : null"
              @click="selectedDate = day.date">
              <span>{{ day.day }}</span>
              <span v-if="day.record" class="day-check" aria-hidden="true">✓</span>
            </button>
          </template>
        </div>
        <div v-if="selectedRecord" class="calendar-note card" aria-live="polite">
          <h4>{{ selectedRecord.date }} 打卡</h4>
          <p>{{ selectedRecord.content }}</p>
        </div>
      </div>

      <div class="badges-entry">
        <el-button type="warning" plain @click="$router.push('/badges')">
          🏅 查看我的星光收集册
        </el-button>
      </div>
    </div>
  </div>
</template>

<script>
import { mapState, mapActions, mapGetters } from 'vuex'
import { formatDate } from '@/utils/helpers'

export default {
  name: 'Challenge',
  data() {
    return {
      noteText: '',
      submitting: false,
      error: '',
      displayedMonth: '',
      selectedDate: '',
      weekdays: ['日', '一', '二', '三', '四', '五', '六'],
      weekTasks: [
        { day: 1, icon: '💌', title: '写一句感谢自己的话', desc: '今天你最想感谢自己的一件事是什么？把它写下来。' },
        { day: 2, icon: '😊', title: '回忆一件今天让你笑的事', desc: '哪怕只是一个微笑的瞬间，也值得被记住。' },
        { day: 3, icon: '💬', title: '给一个陌生人留一句鼓励', desc: '去留言墙，给素未谋面的陌生人一句温暖。' },
        { day: 4, icon: '📝', title: '写下明天想做的一件小事', desc: '小到「喝一杯喜欢的奶茶」也可以。' },
        { day: 5, icon: '📖', title: '翻一条旧留言，重新感受它', desc: '去故事墙或留言墙，找一条旧内容再看一遍。' },
        { day: 6, icon: '✉️', title: '给未来的自己写一句叮咛', desc: '一句话就好，寄给十年后的你。' },
        { day: 0, icon: '🌟', title: '总结本周最温暖的瞬间', desc: '回顾这一周，哪一刻让你觉得「活着真好」？' }
      ]
    }
  },
  mounted() {
    this.loadProgress()
    window.addEventListener('focus', this.loadProgress)
  },
  beforeDestroy() {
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
.challenge-page { padding: 48px 0 80px; }
.challenge-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; flex-wrap: wrap; gap: 8px; }
.today-info { font-size: 16px; color: @text-secondary; }
.streak-info { font-size: 16px; color: @accent-color; strong { font-size: 24px; font-family: @font-family-en; } }
.streak-best { color: @text-secondary; margin-left: 10px; font-size: 14px; }
.challenge-error { color: @danger-color; }
.challenge-card { max-width: 500px; margin: 0 auto 48px; text-align: center; padding: 48px 32px; }
.challenge-icon { font-size: 56px; margin-bottom: 16px; }
.challenge-title { font-size: 22px; font-weight: 600; margin-bottom: 12px; color: @primary-color; }
.challenge-desc { font-size: 15px; color: @text-secondary; margin-bottom: 28px; line-height: 1.8; }
.note-input { margin-bottom: 20px; text-align: left; }
.today-note { text-align: left; margin-bottom: 20px; padding: 16px; background: rgba(232, 141, 94, 0.08); border-radius: 8px; }
.note-label { font-size: 13px; color: @text-secondary; margin-bottom: 6px; }
.note-content { font-size: 15px; color: @text-color; line-height: 1.8; }
.checkin-btn { padding: 14px 48px; font-size: 16px; border-radius: 28px; }
.calendar-section { max-width: 600px; margin: 0 auto 48px; }
.calendar-toolbar { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.section-title { font-size: 18px; text-align: center; margin-bottom: 20px; color: @primary-color; }
.calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
.weekday { text-align: center; color: @text-secondary; padding-bottom: 5px; font-size: 13px; }
.calendar-day { aspect-ratio: 1; display: flex; align-items: center; justify-content: center; border-radius: @border-radius-sm; border: 1px solid transparent; background: @card-bg; position: relative; font-size: 14px; color: @text-color; }
.calendar-day:enabled { cursor: pointer; }
.calendar-day.selected { outline: 2px solid @accent-color; outline-offset: 2px; }
.calendar-day.checked { background: @success-color; color: #fff; }
.calendar-day.today { border: 2px solid @accent-color; }
.day-check { position: absolute; bottom: 2px; right: 2px; font-size: 10px; }
.badges-entry { text-align: center; }
.calendar-note { margin-top: 16px; padding: 16px; }
.calendar-note p { margin-top: 8px; overflow-wrap: anywhere; white-space: pre-wrap; }
@media (max-width: @screen-sm) { .challenge-header { flex-direction: column; text-align: center; } }
</style>
