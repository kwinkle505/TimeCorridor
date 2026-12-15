<template>
  <div class="container community gallery-page">
    <h1 class="page-title">胶囊陈列馆</h1>
    <p class="page-subtitle">每一个胶囊，都是一段封存的时光。</p>
    <div class="tools">
      <div class="order" role="group" aria-label="按封存年份筛选">
        <button v-for="year in ['all', ...publicYears]" :key="year" class="choice" type="button"
          :aria-pressed="yearFilter === year" @click="changeYear(year)">{{ year === 'all' ? '全部' : year }}</button>
      </div>
      <router-link to="/capsule"><AppIcon name="el-icon-box" />封存胶囊</router-link>
    </div>

    <p v-if="publicLoading" class="status" role="status">正在加载胶囊…</p>
    <div v-else-if="loadError" class="status">
      <p role="alert">{{ loadError }}</p>
      <el-button @click="loadPage">重试</el-button>
    </div>
    <template v-else-if="publicCapsules.length">
      <p class="results" role="status">{{ publicTotal }} 个时光胶囊</p>
      <div class="grid">
        <button v-for="cap in publicCapsules" :key="cap.id" type="button" class="gallery-card"
          :class="{ locked: cap.locked }" @click="openDetail(cap)">
          <span class="card-head">
            <AppIcon :name="cap.locked ? 'el-icon-lock' : 'el-icon-unlock'" />
            {{ cap.locked ? '封存中' : '已可开启' }}
            <span class="capsule-likes"><span aria-hidden="true">♡</span> {{ cap.likes || 0 }}</span>
          </span>
          <span class="card-body">
            <span class="card-info">
              <strong>{{ cap.name }}</strong>
              <span class="capsule-date">{{ formatDate(cap.sealDate) }} 封存</span>
            </span>
            <img class="bottle" src="/images/post/bottle.webp" alt="" width="84" height="84" />
          </span>
          <span class="card-foot">
            <span v-if="cap.locked">{{ getCountdown(cap.openDate) }}</span>
            <span v-else>{{ cap.items.map(item => itemName(item.type)).join(' · ') || '查看胶囊' }}</span>
            <AppIcon name="el-icon-right" />
          </span>
        </button>
      </div>
    </template>
    <div v-else class="empty-state">
      <img src="/images/post/bottle.webp" alt="" width="144" height="144" />
      <p>陈列馆还是空的，成为第一个封存时光的人吧。</p>
      <el-button type="primary" @click="$router.push('/capsule')">去封存胶囊</el-button>
    </div>

    <el-pagination v-if="!loadError && publicTotal > pageSize" layout="prev, pager, next"
      class="paging" :pager-count="5" :total="publicTotal" :page-size="pageSize"
      :current-page="currentPage" @current-change="changePage" />

    <el-dialog v-model="detailVisible" :title="currentCap?.name || ''" width="min(94vw, 540px)" class="gallery-dialog">
      <div v-if="currentCap" class="cap-detail">
        <p class="dates">
          <span>{{ formatDate(currentCap.sealDate) }} 封存</span>
          <span>{{ formatDate(currentCap.openDate) }} 开启</span>
        </p>
        <div v-if="currentCap.locked" class="waiting">
          <img src="/images/post/bottle.webp" alt="" width="134" height="134" />
          <p>胶囊仍在封存中</p>
        </div>
        <div v-else class="detail-items">
          <div v-for="(item, index) in currentCap.items" :key="index" class="detail-item">
            <span class="item-kind">{{ itemName(item.type) }}</span>
            <div class="item-content">
              <img v-if="capsuleImage(item)" :src="capsuleImage(item)" :alt="item.content || '胶囊照片'" class="capsule-photo" />
              <span>{{ item.content }}</span>
            </div>
          </div>
        </div>
        <el-button type="primary" :loading="liking" @click="likeCap(currentCap.id)">
          {{ currentCap._liked ? '已点赞' : '点赞' }} {{ currentCap.likes || 0 }}
        </el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import '@/assets/styles/community.less'
import { mapState, mapGetters, mapActions } from 'vuex'
import { capsuleDate, capsuleImage } from '@/utils/capsules'

export default {
  name: 'Gallery',
  data() {
    return { yearFilter: 'all', currentPage: 1, pageSize: 9, detailVisible: false, currentCap: null, loadError: '', liking: false }
  },
  computed: {
    ...mapState('capsule', ['publicCapsules', 'publicTotal', 'publicYears', 'publicLoading']),
    ...mapGetters('auth', ['isLoggedIn'])
  },
  methods: {
    ...mapActions('capsule', ['likeCapsule', 'loadPublicCapsules']),
    capsuleImage,
    async loadPage() {
      this.loadError = ''
      const year = this.yearFilter === 'all' ? undefined : this.yearFilter
      try {
        await this.loadPublicCapsules({ page: this.currentPage, size: this.pageSize, year })
      } catch (err) {
        this.loadError = err.message || '无法加载公开胶囊'
      }
    },
    changeYear(year) {
      if (year === this.yearFilter) return
      this.yearFilter = year
      this.currentPage = 1
      this.loadPage()
    },
    changePage(page) {
      if (this.currentPage === page) return
      this.currentPage = page
      this.loadPage()
    },
    formatDate(d) {
      if (!d) return ''
      const date = capsuleDate(d)
      return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
    },
    getCountdown(openDate) {
      const opens = capsuleDate(openDate)
      if (!opens) return '等待开启'
      const today = new Date()
      // 开启日按日历计算，避免在前一天显示为“还有 0 天”。
      const calendar = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
      const days = (calendar(opens) - calendar(today)) / 86400000
      return days > 0 ? `还有 ${days} 天开启` : '等待开启'
    },
    itemName(type) {
      const names = { photo: '照片', song: '歌曲', word: '话语', secret: '秘密', wish: '心愿' }
      return names[type] || '物品'
    },
    openDetail(cap) { this.currentCap = cap; this.detailVisible = true },
    async likeCap(id) {
      if (!this.isLoggedIn) {
        this.$message.info('登录后才能点赞哦')
        return
      }
      if (this.liking) return
      this.liking = true
      const result = await this.likeCapsule(id)
      this.liking = false
      if (result.success) {
        // 同步更新弹窗中的 currentCap
        if (this.currentCap && this.currentCap.id == id) {
          this.currentCap.likes = result.likes
          this.currentCap._liked = result.liked
        }
        this.$message.success(result.liked ? '点赞成功' : '已取消点赞')
      } else {
        this.$message.error(result.message || '操作失败')
      }
    }
  },
  mounted() {
    this.loadPage()
  }
}
</script>

<style lang="less" scoped>
.gallery-page .order { max-width: 100%; gap: 6px 20px; }
.gallery-card {
  display: flex; flex-direction: column; padding: 20px 22px 14px;
  text-align: left; font: inherit; color: var(--tc-ink);
  background: var(--tc-paper); border: 1px solid var(--tc-edge);
  border-radius: 8px; cursor: pointer;
  transition: border-color .2s, box-shadow .2s;
  &:hover { border-color: var(--tc-teal); box-shadow: 0 4px 16px #20403810; }
  &.locked .card-head { color: var(--seal); }
  &.locked .bottle { opacity: .76; }
}
.card-head, .card-body, .card-foot, .capsule-likes {
  display: flex; width: 100%; align-items: center;
  gap: 7px; color: var(--tc-teal); font-size: 14px;
}
.card-head .app-icon, .card-foot .app-icon { font-size: 17px; flex: none; }
.capsule-likes { width: auto; margin-left: auto; color: var(--tc-muted); }
.capsule-likes span { font: 22px/1 Georgia, serif; }
.card-body { margin: 14px 0; flex: 1; justify-content: space-between; }
.card-info { display: grid; gap: 8px; min-width: 0; overflow-wrap: anywhere; }
.card-info strong { color: var(--tc-ink); font: 600 21px/1.55 var(--tc-serif); }
.capsule-date { color: var(--tc-muted); font-size: 13px; }
.bottle { flex: none; width: min(32%, 84px); height: auto; }
img { object-fit: contain; }
.card-foot {
  border-top: 1px dashed var(--tc-edge); justify-content: space-between;
  padding-top: 12px; font-size: 13px; line-height: 1.8; overflow-wrap: anywhere;
}
.empty-state, .waiting {
  text-align: center;
  padding: 28px 0;
  color: var(--tc-muted);
  p { margin-top: 10px; }
  .el-button { margin-top: 20px; min-height: 44px; }
}
:deep(.gallery-dialog) {
  padding: clamp(12px, 3vw, 28px);
  .el-dialog__title { font: 600 22px/1.5 var(--tc-serif); overflow-wrap: anywhere; }
}
.cap-detail {
  color: var(--tc-ink);
  .dates { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--tc-muted); }
  .detail-items { margin: 12px 0 20px; }
  .detail-item {
    display: flex;
    gap: 16px; padding: 16px 0;
    border-bottom: 1px solid var(--tc-edge);
  }
  .item-kind { color: var(--tc-teal); flex: none; line-height: 2; }
  .item-content { font: 17px/1.7 var(--tc-serif); min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
  .capsule-photo { display: block; max-width: 100%; max-height: 320px; margin-bottom: 8px; }
  .el-button { min-height: 44px; }
}
</style>
