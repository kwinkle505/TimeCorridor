<template>
  <div class="profile-page">
    <div v-if="currentUser" class="container">
      <header class="profile-heading">
        <div>
          <h1 class="page-title">我的时空足迹</h1>
          <p class="page-subtitle">{{ currentUser.nickname || currentUser.username }}<span v-if="profile"> · 累计来访 {{ profile.stats.visitDays }} 天</span></p>
        </div>
        <nav class="profile-inbox" aria-label="个人记录">
          <router-link class="mailbox" :to="{ name: 'Inbox' }"><AppIcon name="el-icon-message" /> 打开我的信箱</router-link>
          <router-link to="/timeline"><AppIcon name="el-icon-time" /> 时光长廊</router-link>
          <router-link :to="{ name: 'Journal' }"><AppIcon name="el-icon-notebook-2" /> 情绪日记</router-link>
          <router-link :to="{ name: 'AnnualReview' }"><AppIcon name="el-icon-reading" /> 年度回顾</router-link>
        </nav>
      </header>

      <dl class="stats-grid" aria-label="个人统计">
        <div class="stat-card" v-for="s in statCards" :key="s.label">
          <dt><AppIcon :name="s.icon" /> {{ s.label }}</dt>
          <dd><strong>{{ s.value }}</strong> {{ s.unit }}</dd>
        </div>
      </dl>

      <Favorites :key="refreshKey" @changed="$store.dispatch('auth/fetchProfile')" />

      <!-- 时间线 -->
      <section class="timeline-section" v-if="timeline.length">
        <h2 class="section-title">最近动态</h2>
        <ol class="timeline">
          <li v-for="item in timeline" :key="item.id">
            <router-link :to="item.link" class="timeline-content">
              <time :datetime="item.date">{{ item.date }}</time>
              <span class="timeline-text">{{ item.text }}</span>
              <span class="timeline-link">查看 <AppIcon name="el-icon-right" /></span>
            </router-link>
          </li>
        </ol>
      </section>

      <div class="profile-settings">
        <section class="user-info-section">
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
        <section class="data-section">
          <h2 class="section-title">数据管理</h2>
          <div class="data-actions">
            <el-button plain @click="migrateOldData" :loading="migrating" :disabled="clearing || exporting">导入旧数据</el-button>
            <el-button type="primary" plain :loading="exporting" :disabled="clearing || migrating" @click="exportData">导出账号数据</el-button>
          </div>
          <p class="migrate-result">未拆封的定时信和未开启的胶囊只导出基本信息。要备份正文，请先打开再导出。</p>
          <p v-if="migrateResult" role="status" class="migrate-result">{{ migrateResult }}</p>
          <details v-if="migrationIssues.length">
            <summary>查看 {{ migrationIssues.length }} 条失败原因</summary>
            <p v-for="issue in migrationIssues" :key="issue">{{ issue }}</p>
          </details>
          <div class="clear-data">
            <p>清空后无法恢复，请先备份。</p>
            <el-button type="danger" plain :loading="clearing" :disabled="exporting || migrating" @click="confirmClear">清空账号内容</el-button>
          </div>
        </section>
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
        { icon: 'el-icon-edit-outline', label: '写过的信', value: stats.letterCount || 0, unit: '封' },
        { icon: 'el-icon-message', label: '收到回信', value: stats.replyCount || 0, unit: '封' },
        { icon: 'el-icon-box', label: '封存胶囊', value: stats.capsuleCount || 0, unit: '个' },
        { icon: 'el-icon-chat-dot-round', label: '树洞倾诉', value: stats.treeholeCount || 0, unit: '次' },
        { icon: 'el-icon-collection-tag', label: '收藏句签', value: stats.quoteCount || 0, unit: '张' },
        { icon: 'el-icon-postcard', label: '留下的话', value: stats.wallCount || 0, unit: '条' },
        { icon: 'el-icon-date', label: '打卡记录', value: stats.challengeCount || 0, unit: '天' },
        { icon: 'el-icon-reading', label: '公开信件', value: stats.publicLetterCount || 0, unit: '封' }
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
.profile-page { padding-block: clamp(28px, 4.5vw, 56px) 72px; color: var(--tc-ink); }
.profile-page .container { max-width: 1060px; }
.profile-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 18px; margin-bottom: 28px; }
.profile-heading > div { min-width: 0; }
.profile-page .page-title, .profile-page .page-subtitle { text-align: left; }
.profile-page .page-subtitle { margin-bottom: 0; overflow-wrap: anywhere; }
.profile-inbox { display: flex; gap: 6px 18px; flex-wrap: wrap; }
.profile-inbox a { display: inline-flex; gap: 6px; align-items: center; justify-content: center; min-height: 44px; font-size: 14px; }
.profile-inbox .app-icon { font-size: 17px; }
.profile-inbox .mailbox { background: var(--tc-teal); color: var(--tc-on-teal); border-radius: 9px; padding-inline: 16px; }
.profile-inbox .mailbox:hover { background: var(--el-color-primary-dark-2); }
.profile-inbox a:not(.mailbox):hover, .timeline-content:hover .timeline-text { text-decoration: underline; text-underline-offset: 5px; }
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border: 1px solid var(--tc-edge);
  background: var(--tc-paper);
  padding-inline: 16px;
  border-radius: 10px;
}
.stat-card { padding: 18px 12px; display: flex; justify-content: center; align-items: center; gap: 12px; flex-wrap: wrap; }
.stat-card:nth-child(n + 5) { border-top: 1px dashed var(--tc-edge); }
.stat-card dt { display: inline-flex; align-items: center; gap: 7px; font-size: 14px; color: var(--tc-muted); }
.stat-card .app-icon { color: var(--tc-teal); font-size: 18px; }
.stat-card dd { color: var(--tc-muted); font-size: 13px; overflow-wrap: anywhere; }
.stat-card strong { font: 500 25px/1.3 Georgia, serif; color: var(--tc-ink); }
.section-title, .profile-page .favorites :deep(h2) { font: 600 22px/1.5 var(--tc-serif); color: var(--tc-ink); }
.section-title { margin-bottom: 16px; }
.profile-page .favorites {
  padding: 0;
  border: 0;
  background: transparent;
  margin: 34px 0;
  box-shadow: none;
  color: var(--tc-ink);
}
.profile-page .favorites :deep(.filters button[aria-pressed=true]) { color: var(--tc-on-teal); background: var(--tc-teal); }
.profile-page .favorites :deep(li > div) { min-width: 0; }
.profile-page .favorites :deep(.el-pagination) { --el-pagination-button-width: 28px; }
.timeline-section { margin: 34px 0; }
.timeline { list-style: none; margin-left: 6px; }
.timeline li { position: relative; border-left: 1px solid var(--tc-edge); padding-left: 20px; }
.timeline li::before { position: absolute; left: -4px; top: 21px; content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--tc-teal); }
.timeline li:first-child::before { background: var(--seal); }
.timeline-content { display: grid; min-height: 49px; padding-block: 9px; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 6px 20px; font-size: 15px; }
.timeline-content time { font: 14px Georgia, serif; color: var(--tc-muted); }
.timeline-text { overflow-wrap: anywhere; color: var(--tc-ink); }
.timeline-link { font-size: 14px; }
.profile-settings { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); background: var(--tc-paper); border-radius: 10px; border: 1px solid var(--tc-edge); }
.profile-settings section { min-width: 0; padding: clamp(20px, 3.4vw, 34px); }
.user-info-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 8px 0; }
.info-label { font-size: 14px; color: var(--tc-muted); min-width: 40px; }
.info-value { font-size: 15px; overflow-wrap: anywhere; }
.data-section { border-left: 1px dashed var(--tc-edge); }
.data-actions, .clear-data { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.data-actions .el-button, .clear-data .el-button { margin: 0; min-height: 40px; }
.data-section .migrate-result, .data-section details, .clear-data p { font-size: 14px; color: var(--tc-muted); overflow-wrap: anywhere; }
.data-section .migrate-result, .data-section details { margin-top: 12px; }
.data-section summary { cursor: pointer; }
.data-section details, .migrate-result[role=status] { color: var(--seal); }
.clear-data { border-top: 1px solid var(--tc-edge); margin-top: 18px; padding-top: 18px; justify-content: space-between; }
.clear-data .el-button--danger { color: var(--seal); border-color: currentColor; background: transparent; }
.clear-data .el-button--danger:enabled:hover { background: color-mix(in srgb, var(--seal) 9%, transparent); }
.clear-data .is-disabled { opacity: .55; }
@media (max-width: 860px) {
  .stat-card { flex-direction: column; gap: 6px; }
  .profile-settings { grid-template-columns: minmax(0, 1fr); }
  .data-section { border: 0; border-top: 1px dashed var(--tc-edge); }
}
@media (max-width: 600px) {
  .profile-heading { margin-bottom: 20px; }
  .profile-inbox { display: grid; width: 100%; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .profile-inbox a { padding-inline: 6px; border: 1px solid var(--tc-edge); border-radius: 9px; }
  .profile-inbox .mailbox { padding-inline: 6px; }
  .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); padding-inline: 8px; }
  .stat-card { padding: 12px 4px; flex-direction: row; gap: 6px; }
  .stat-card:nth-child(n + 3) { border-top: 1px dashed var(--tc-edge); }
  .stat-card strong { font-size: 20px; }
  .profile-page .favorites { margin-block: 26px; }
  .profile-page .favorites :deep(.filters button) { padding-inline: 10px; }
  .timeline-content { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; }
  .timeline-content time { grid-column: 1 / -1; }
  .data-actions .el-button { padding-inline: 10px; }
}
@media (max-width: 395px) {
  .stat-card .app-icon { display: none; }
  .stat-card dt { font-size: 13px; }
  .profile-settings section { padding-inline: 14px; }
}
</style>
