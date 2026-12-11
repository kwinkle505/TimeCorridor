<template>
  <div class="badges-page">
    <div class="container">
      <h1 class="page-title">🏅 星光收集册</h1>
      <p class="page-subtitle">每一枚徽章都是一段珍贵的回忆</p>

      <template v-if="isLoggedIn">
        <p v-if="loading" class="badge-status" role="status">正在加载徽章…</p>
        <div v-else-if="error" class="badge-status" role="alert">
          <p>{{ error }}</p>
          <el-button @click="loadBadges">重试</el-button>
        </div>
        <template v-else>
          <div class="badges-progress">
            <div class="progress-text">已获得 <strong>{{ earnedCount }}</strong> / {{ badges.length }} 枚徽章</div>
            <el-progress :percentage="progressPercent" :stroke-width="12" color="#D4926A" />
          </div>

          <div class="badges-grid">
            <div
              v-for="badge in badges"
              :key="badge.id"
              class="badge-card card"
              :class="{ earned: badge.earned }"
            >
              <div class="badge-icon">{{ badge.icon }}</div>
              <h4 class="badge-name">{{ badge.name }}</h4>
              <p v-if="!badge.earned" class="badge-condition">{{ badge.current }} / {{ badge.target }}</p>
              <p class="badge-desc">{{ badge.description }}</p>
              <div v-if="!badge.earned" class="badge-progress">
                <el-progress :percentage="badge.percentage" :show-text="true" :stroke-width="4" />
              </div>
              <div v-else class="badge-earned-tag">✨ 已获得</div>
            </div>
          </div>
        </template>
      </template>

      <div v-else class="auth-tip">
        <p>请先登录后查看星光收集册</p>
      </div>
    </div>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { badgeList } from '@/utils/badges'
import { userApi } from '@/api'

export default {
  name: 'Badges',
  data() {
    return { progress: {}, loading: true, error: '' }
  },
  computed: {
    ...mapGetters('auth', ['isLoggedIn']),
    earnedCount() { return this.badges.filter(badge => badge.earned).length },
    progressPercent() { return Math.round((this.earnedCount / badgeList.length) * 100) },
    badges() {
      return badgeList.map(badge => {
        const { current = 0, target = 1, earned = false } = this.progress[badge.id] || {}
        return { ...badge, current, target, earned, percentage: Math.round(100 * current / target) }
      })
    }
  },
  mounted() {
    this.loadBadges()
  },
  methods: {
    async loadBadges() {
      this.loading = true
      this.error = ''
      try {
        this.progress = await userApi.syncBadges()
      } catch (err) {
        this.error = err.message || '无法加载徽章'
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style lang="less" scoped>
.badges-page { padding: 48px 0 80px; }
.badge-status { text-align: center; padding: 30px 0; }
.badges-progress { max-width: 500px; margin: 0 auto 48px; text-align: center; }
.progress-text { font-size: 16px; margin-bottom: 12px; color: @text-color; strong { font-size: 24px; color: @accent-color; font-family: @font-family-en; } }
.badges-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; max-width: 900px; margin: 0 auto; }
.badge-card { text-align: center; padding: 28px 16px; position: relative; }
.badge-card.earned { border: 2px solid @accent-color; animation: glowBadge 2s ease-in-out infinite; }
.badge-card.unearned { opacity: 0.6; }
.badge-icon { font-size: 40px; margin-bottom: 8px; }
.badge-name { font-size: 15px; font-weight: 600; margin-bottom: 6px; color: @primary-color; }
.badge-condition { font-size: 12px; color: @accent-color; margin-bottom: 6px; }
.badge-desc { font-size: 12px; color: @text-secondary; line-height: 1.5; margin-bottom: 8px; }
.badge-earned-tag { font-size: 12px; color: @accent-color; font-weight: 500; }
@keyframes glowBadge {
  0%, 100% { box-shadow: 0 0 8px rgba(232, 141, 94, 0.2); }
  50% { box-shadow: 0 0 20px rgba(232, 141, 94, 0.5); }
}
@media (max-width: @screen-md) { .badges-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: @screen-sm) { .badges-grid { grid-template-columns: 1fr; max-width: 320px; } }
</style>
