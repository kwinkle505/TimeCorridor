<template>
  <div class="profile-page">
    <div v-if="currentUser" class="container">
      <h1 class="page-title">我的时空足迹</h1>
      <p class="page-subtitle">{{ currentUser.nickname || currentUser.username }}<span v-if="profile"> · 累计来访 {{ profile.stats.visitDays }} 天</span></p>
      <div class="profile-inbox">
        <router-link class="el-button" to="/timeline">时光长廊</router-link>
        <router-link class="el-button el-button--primary" :to="{ name: 'Inbox' }">打开我的信箱</router-link>
        <router-link class="el-button" :to="{ name: 'Journal' }">情绪日记</router-link>
        <router-link class="el-button" :to="{ name: 'AnnualReview' }">年度回顾</router-link>
      </div>

      <Favorites :key="refreshKey" @changed="$store.dispatch('auth/fetchProfile')" />
      <div class="stats-grid">
        <div class="stat-card card" v-for="s in statCards" :key="s.label">
          <div class="stat-icon">{{ s.icon }}</div>
          <div class="stat-value">{{ s.value }}</div>
          <div class="stat-label">{{ s.label }}</div>
        </div>
      </div>

      <!-- 时间线 -->
      <div class="timeline-section" v-if="timeline.length">
        <h3 class="section-title">最近动态</h3>
        <div class="timeline">
          <div v-for="item in timeline" :key="item.id" class="timeline-item">
            <div class="timeline-dot"></div>
            <div class="timeline-content">
              <span class="timeline-date">{{ item.date }}</span>
              <span class="timeline-text">{{ item.text }}</span>
              <router-link v-if="item.link" :to="item.link" class="timeline-link">→ 查看</router-link>
            </div>
          </div>
        </div>
      </div>

      <section class="user-info-section card">
        <h2 class="section-title">个人资料</h2>
        <div class="user-info-row">
          <span class="info-label">昵称</span>
          <span class="info-value">{{ currentUser.nickname || currentUser.username }}</span>
        </div>
        <div class="user-info-row">
          <span class="info-label">性别</span>
          <el-radio-group v-model="editGender" aria-label="性别" @change="updateGender">
            <el-radio-button value="male">男</el-radio-button>
            <el-radio-button value="female">女</el-radio-button>
            <el-radio-button value="secret">保密</el-radio-button>
          </el-radio-group>
        </div>
      </section>

      <!-- 数据管理 -->
      <div class="data-section card">
        <h3 class="section-title">数据管理</h3>
        <div class="data-actions">
          <el-button type="warning" plain @click="migrateOldData" :loading="migrating" :disabled="clearing || exporting">导入旧数据</el-button>
          <el-button type="primary" plain :loading="exporting" :disabled="clearing || migrating" @click="exportData">导出账号数据</el-button>
          <el-button type="danger" plain :loading="clearing" :disabled="exporting || migrating" @click="confirmClear">清空账号内容</el-button>
        </div>
        <p class="migrate-result">未拆封的定时信和未开启的胶囊只导出基本信息。要备份正文，请先打开再导出。</p>
        <p v-if="migrateResult" role="status" class="migrate-result">{{ migrateResult }}</p>
        <details v-if="migrationIssues.length">
          <summary>查看 {{ migrationIssues.length }} 条失败原因</summary>
          <p v-for="issue in migrationIssues" :key="issue">{{ issue }}</p>
        </details>
      </div>
    </div>
  </div>
</template>

<script>
import { mapState, mapGetters } from 'vuex'
import Favorites from '@/components/Favorites.vue'
import storage from '@/utils/storage'
import { userApi } from '@/api'
import { readLegacyData, importBatches } from '@/utils/legacyImport'

export default {
  name: 'Profile',
  components: { Favorites },
  data() {
    return {
      refreshKey: 0,
      recent: [],
      migrating: false,
      exporting: false,
      clearing: false,
      migrateResult: '', migrationIssues: [],
      editGender: 'secret'
    }
  },
  computed: {
    ...mapGetters('auth', ['isLoggedIn']),
    ...mapState('auth', ['profile']),
    currentUser() { return this.isLoggedIn ? this.$store.state.auth.user : null },
    statCards() {
      const stats = this.profile?.stats || {}
      return [
        { icon: '✉️', label: '写了', value: (stats.letterCount || 0) + ' 封信' },
        { icon: '📨', label: '收到', value: (stats.replyCount || 0) + ' 封回信' },
        { icon: '📦', label: '封存', value: (stats.capsuleCount || 0) + ' 个胶囊' },
        { icon: '💭', label: '树洞', value: (stats.treeholeCount || 0) + ' 次倾诉' },
        { icon: '🎲', label: '句签', value: (stats.quoteCount || 0) + ' 张' },
        { icon: '💬', label: '留言', value: (stats.wallCount || 0) + ' 条' },
        { icon: '📅', label: '打卡', value: (stats.challengeCount || 0) + ' 天' },
        { icon: '📖', label: '公开信件', value: (stats.publicLetterCount || 0) + ' 封' }
      ]
    },
    timeline() {
      return this.recent.map(item => {
        const base = { id: item.kind + item.id, date: item.day }
        if (item.kind === 'journal') return { ...base, text: '日记 · ' + item.label, link: { path: '/journal', query: { day: item.day } } }
        if (item.kind === 'capsule') return { ...base, text: '封存胶囊 · ' + item.label, link: { path: '/capsule', query: { capsule: item.id } } }
        return { ...base, text: '写信给' + (item.label || '未来'), link: { path: '/inbox', query: { letter: item.id } } }
      })
    }
  },
  mounted() {
    if (this.currentUser && this.currentUser.gender) {
      this.editGender = this.currentUser.gender
    }
    this.refreshData()
  },
  watch: {
    currentUser: {
      handler(user) {
        if (user && user.gender) {
          this.editGender = user.gender
        }
      },
      immediate: true
    }
  },
  methods: {
    async loadRecent() {
      try {
        const data = await userApi.getTimeline('all', 1)
        this.recent = data.list
      } catch {
        this.recent = []
      }
    },
    refreshData() {
      return Promise.all([
        this.$store.dispatch('auth/fetchProfile'),
        this.loadRecent(),
        this.$store.dispatch('settings/syncCollectedQuotes')
      ])
    },
    async exportData() {
      if (this.exporting || this.clearing || this.migrating) return
      this.exporting = true
      try {
        const data = await userApi.exportData()
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = `时空回廊数据_${new Date().toISOString().slice(0, 10)}.json`
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
        this.$message.success('已导出账号数据。未拆封的定时信和未开启的胶囊仅包含基本信息。')
      } catch (err) {
        this.$message.error(err.message || '导出失败，请重试')
      } finally {
        this.exporting = false
      }
    },
    async confirmClear() {
      if (this.clearing || this.exporting || this.migrating) return
      this.clearing = true
      try {
        let password
        try {
          const { value } = await this.$prompt(
            '这会永久删除本账号的信件、私人便笺、日记、树洞、胶囊、留言、收藏、打卡、点赞、访问记录和徽章。请输入当前密码确认。',
            '清空账号内容',
            { inputType: 'password', inputValidator: value => Boolean(value) || '请输入当前密码',
              confirmButtonText: '永久清空', cancelButtonText: '取消', type: 'warning' }
          )
          password = value
        } catch {
          return
        }
        await userApi.clearData(password)
        this.$store.commit('letter/SET_UNREAD_DELIVERIES', 0)
        storage.user.clearAll()
        this.refreshKey++
        this.$store.commit('letter/SET_LETTERS', [])
        this.$store.commit('capsule/SET_CAPSULES', [])
        this.$store.commit('treehole/CLEAR_MESSAGES')
        try { sessionStorage.removeItem('tc_letter_draft_' + this.currentUser.id) } catch { /* 暂存不可用 */ }
        this.migrateResult = ''
        this.migrationIssues = []
        await this.refreshData()
        this.$message.success('账号内容已清空')
      } catch (err) {
        this.$message.error(err.message || '清空失败，请重试')
      } finally {
        this.clearing = false
      }
    },
    async updateGender() {
      try {
        await userApi.updateProfile({ gender: this.editGender })
        this.$store.commit('auth/SET_USER', { ...this.currentUser, gender: this.editGender })
        storage.set('current_user', { ...this.currentUser, gender: this.editGender })
        this.$message.success('性别已更新')
      } catch (err) {
        this.editGender = this.currentUser?.gender || 'secret'
        this.$message.error(err.message || '更新失败')
      }
    },
    async migrateOldData() {
      if (this.migrating) return
      const session = this.$store.state.auth.token
      this.migrationIssues = []
      this.migrateResult = ''
      let progress = ''
      try {
        const { data, total, summary, visibility } = readLegacyData()
        if (!total) {
          this.migrateResult = '此浏览器中没有找到旧数据'
          return
        }
        try {
          await this.$confirm('将此浏览器中的旧记录导入当前账号 ' + this.currentUser.username + '。' +
            summary + '。' + visibility + ' 请确认这些记录属于你。相同记录会跳过，原数据将保留。',
          '导入旧数据', { confirmButtonText: '确认导入', cancelButtonText: '取消', type: 'warning' })
        } catch { return }
        this.migrating = true
        const result = await importBatches(data, session, counts => {
          progress = '新增 ' + counts.added + ' 条，重复 ' + counts.skipped + ' 条，失败 ' + counts.failed +
            ' 条，忽略独立 AI 回复 ' + counts.ignored + ' 条'
          this.migrateResult = '正在导入… ' + progress
          this.migrationIssues = [...counts.issues]
        })
        this.migrateResult = '处理完毕。' + progress
        if (result.added) await this.refreshData()
      } catch (err) {
        this.migrateResult = progress + ' 导入中断，已完成的批次保留，可重新导入。' + (err.message || '')
      } finally {
        this.migrating = false
      }
    }
  }
}
</script>

<style lang="less" scoped>
.profile-page { padding: 36px 0 80px; }
.profile-page .container { max-width: 990px; }
.profile-page .card { transform: none; }
.profile-page .page-subtitle { margin-bottom: 18px; overflow-wrap: anywhere; }
.profile-page .data-actions .el-button { margin-left: 0; }
.profile-page .timeline-link { color: var(--seal); }
.profile-page .timeline-text, .info-value { overflow-wrap: anywhere; }
.dark-mode .profile-page {
  .info-value, .info-label, .timeline-text, .section-title, .timeline-date, .stat-value, .stat-label { color: @dark-text-color; }
}
.profile-inbox { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; margin-bottom: 26px; }
.profile-inbox .el-button { margin-left: 0; }
.user-info-section { padding: 24px; margin-bottom: 32px; }
.user-info-row { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; padding: 8px 0; }
.info-label { font-size: 14px; color: @text-secondary; min-width: 60px; }
.info-value { font-size: 15px; color: @text-color; font-weight: 500; }
.stats-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-bottom: 48px; }
.stat-card { text-align: center; padding: 24px 16px; }
.stat-icon { font-size: 32px; margin-bottom: 8px; }
.stat-value { font-size: 16px; font-weight: 600; color: @primary-color; margin-bottom: 4px; }
.stat-label { font-size: 13px; color: @text-secondary; }
.timeline-section { margin-bottom: 48px; }
.timeline { border-left: 2px solid @border-color; margin-left: 12px; padding-left: 20px; }
.timeline-item { position: relative; margin-bottom: 20px; }
.timeline-dot { position: absolute; left: -25px; top: 4px; width: 10px; height: 10px; border-radius: 50%; background: @accent-color; }
.timeline-content { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.timeline-date { font-size: 12px; color: @text-secondary; }
.timeline-text { font-size: 14px; color: @text-color; }
.timeline-link { font-size: 12px; color: @accent-color; }
.section-title { font-size: 18px; margin-bottom: 20px; color: @primary-color; }
.data-section { padding: 24px; }
.data-actions { display: flex; gap: 16px; flex-wrap: wrap; }
.migrate-result { margin-top: 12px; font-size: 14px; color: @accent-color; }
@media (max-width: @screen-sm) { .stats-grid { grid-template-columns: repeat(2, 1fr); } }
</style>
