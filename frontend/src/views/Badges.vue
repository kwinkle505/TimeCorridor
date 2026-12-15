<template>
  <div class="badges-page">
    <div class="container">
      <header class="album-title">
        <div>
          <h1 class="page-title">星光收集册</h1>
          <p class="page-subtitle">那些认真度过的日子，一枚一枚收在这里。</p>
        </div>
        <div v-if="isLoggedIn && !loading && !error" class="badges-progress">
          <div class="progress-text">已获得 <strong>{{ earnedCount }}</strong> / {{ badges.length }} 枚徽章</div>
          <el-progress :percentage="progressPercent" :stroke-width="5" />
        </div>
      </header>

      <template v-if="isLoggedIn">
        <p v-if="loading" class="badge-status" role="status">正在加载徽章…</p>
        <div v-else-if="error" class="badge-status" role="alert">
          <p>{{ error }}</p>
          <el-button @click="loadBadges">重试</el-button>
        </div>
        <ul v-else class="badges-grid">
          <li v-for="(badge, index) in badges" :key="badge.id" class="badge-card" :class="{ earned: badge.earned }">
            <svg class="stamp" viewBox="0 0 104 96" aria-hidden="true">
              <g :transform="'rotate(' + (index % 2 ? 3 : -3) + ' 52 48)'">
                <rect x="16" y="6" width="72" height="84" fill="#fff9e9" stroke="#cdbc9f" stroke-width="2.5" stroke-dasharray="2 4" />
                <rect x="21" y="11" width="62" height="74" fill="var(--wash)" />
                <path d="M24 14h56v68H24z" fill="none" stroke="currentColor" opacity=".5" />
                <circle cx="52" cy="43" r="22" fill="#fff9e9" fill-opacity=".77" />
                <path :d="motifs[badge.id]" transform="translate(34 25) scale(1.5)" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round" stroke-linecap="round" />
                <path d="M29 21h5m-2.5-2.5v5M70 21h5m-2.5-2.5v5M29 74h12m22 0h12" stroke="currentColor" />
                <text x="52" y="77" font-family="Georgia,serif" font-size="10" letter-spacing="1" text-anchor="middle" fill="currentColor">{{ String(index + 1).padStart(2, '0') }}</text>
              </g>
              <g v-if="badge.earned" transform="rotate(-14 82 71)" stroke="#a0442d" fill="none" stroke-linecap="round">
                <circle cx="82" cy="71" r="16" stroke-width="1.7" />
                <circle cx="82" cy="71" r="13" />
                <path d="M82 62l2.5 6 6.5.5-5 4.5 1.5 6-5.5-3.5-5.5 3.5 1.5-6-5-4.5 6.5-.5z" fill="#a0442d" />
                <path d="M47 68q5-2 9 0t9 0M47 72q5-2 9 0t9 0M47 76q5-2 9 0t9 0" />
              </g>
            </svg>
            <h2 class="badge-name">{{ badge.name }}</h2>
            <p class="badge-desc">{{ badge.description }}</p>
            <div v-if="!badge.earned" class="badge-progress">
              <span>{{ badge.current }} / {{ badge.target }}</span>
              <el-progress :percentage="badge.percentage" :show-text="false" :stroke-width="4" />
            </div>
            <span v-else class="badge-earned-tag">已获得</span>
          </li>
        </ul>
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

const motifs = {
  badge_first_letter: 'M2 5h20v14H2zM2 5l10 8L22 5M3 18l6-7m12 7-6-7',
  badge_treehole_10: 'M12 22v-9m-4 3 4 3 4-3m-9 6h10M8 17a5 5 0 0 1-3-9 7 7 0 0 1 14 0 5 5 0 0 1-3 9M9 10l3 3 4-4',
  badge_capsule_opened: 'M5 2h14M5 22h14M7 2v5l4 5-4 5v5m10-20v5l-4 5 4 5v5M8 7h8m-8 12 4-3 4 3z',
  badge_wall_5_likes: 'M12 21 4 13C-2 6 6 0 12 7 18 0 26 6 20 13zM6 10q-1-2 1-3',
  badge_checkin_7: 'M12 2l2.9 6.3 7.1.9-5.3 4.9 1.5 7.1L12 17.6l-6.2 3.6 1.5-7.1L2 9.2l7.1-.9z',
  badge_quote_20: 'M12 6q-6-3-10-1v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14M5 9l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
  badge_visit_30: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 3M3 6l2-2m14 0 2 2M7 20l-1 2m11-2 1 2',
  badge_all_in_one: 'M3 7l5 5 4-8 4 8 5-5-3 10H6zM6 20h12M12 12v2'
}

export default {
  name: 'Badges',
  data() {
    return { progress: {}, loading: true, error: '', motifs }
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
.badges-page { padding-block: clamp(28px, 4.5vw, 56px) 72px; color: var(--tc-ink); }
.badges-page .container { max-width: 1080px; }
.album-title { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 18px 24px; margin-bottom: 30px; }
.album-title .page-title, .album-title .page-subtitle { text-align: left; }
.album-title .page-subtitle { margin: 0; }
.badge-status, .auth-tip { text-align: center; padding-block: 42px; }
.badges-progress { width: min(100%, 280px); }
.progress-text { font-size: 15px; margin-bottom: 6px; }
.progress-text strong { font: 600 26px Georgia, serif; color: var(--seal); }
.badges-page :deep(.el-progress-bar__outer) { background: var(--tc-edge); }
.badges-page :deep(.el-progress__text) { color: var(--tc-muted); font-size: 13px !important; min-width: 0; }
.badges-grid {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--tc-paper);
  border: 1px solid var(--tc-edge);
  border-radius: 10px;
  box-shadow: 0 3px var(--tc-paper), 0 4px var(--tc-edge), 0 14px 28px #193d3810;
}
.badge-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 26px clamp(16px, 2.3vw, 28px);
  text-align: center;
  border-right: 1px dashed var(--tc-edge);
}
.badge-card:nth-child(4n) { border-right: 0; }
.badge-card:nth-child(n + 5) { border-top: 1px dashed var(--tc-edge); }
.stamp { display: block; width: min(100%, 104px); color: #28594f; --wash: #b4d6c1; }
.badge-card:nth-child(4n + 1) .stamp { color: #76402e; --wash: #e9b494; }
.badge-card:nth-child(4n + 3) .stamp { color: #2e5065; --wash: #abcbd6; }
.badge-card:nth-child(4n) .stamp { color: #6b4d1e; --wash: #ebcc8f; }
.badge-card:not(.earned) .stamp { filter: saturate(.52); opacity: .82; }
.badge-name { font: 600 18px/1.6 var(--tc-serif); margin: 12px 0 6px; color: var(--tc-ink); }
.badge-desc { color: var(--tc-muted); font-size: 14px; margin-bottom: 18px; line-height: 1.75; text-wrap: pretty; }
.badge-progress, .badge-earned-tag { margin-top: auto; font-size: 13px; }
.badge-progress { display: flex; align-items: center; gap: 10px; width: min(100%, 144px); color: var(--tc-muted); }
.badge-progress .el-progress { flex: 1; }
.badge-earned-tag { color: var(--seal); letter-spacing: .16em; }
@media (max-width: @screen-sm) {
  .badges-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .badge-card { padding: 22px 14px; }
  .badge-card:nth-child(2n) { border-right: 0; }
  .badge-card:nth-child(n + 3) { border-top: 1px dashed var(--tc-edge); }
  .album-title { margin-bottom: 22px; }
  .badges-progress { width: 100%; }
  .stamp { width: 90px; }
  .badge-desc { font-size: 13px; }
}
@media (max-width: 375px) {
  .badge-card { padding: 18px 10px; }
  .badge-name { font-size: 16px; }
}
</style>
