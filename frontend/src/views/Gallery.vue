<template>
  <div class="gallery-page">
    <div class="container">
      <h1 class="page-title">🏛️ 胶囊陈列馆 · 穿越时空的碎片</h1>
      <p class="page-subtitle">每一个胶囊都是一段被封存的时光</p>

      <div class="filter-bar">
        <el-radio-group v-model="yearFilter" size="small" @change="changeYear">
          <el-radio-button label="all">全部</el-radio-button>
          <el-radio-button v-for="y in publicYears" :key="y" :label="y">{{ y }}</el-radio-button>
        </el-radio-group>
      </div>

      <p v-if="publicLoading" class="gallery-footer">正在加载胶囊…</p>
      <div v-else-if="loadError" class="empty-state">
        <p>{{ loadError }}</p>
        <el-button @click="loadPage">重试</el-button>
      </div>
      <div v-else-if="publicCapsules.length" class="gallery-grid">
        <div v-for="cap in publicCapsules" :key="cap.id" class="gallery-card card" @click="openDetail(cap)">
          <div class="capsule-icon" :style="{background: cap.color}">📦</div>
          <h4 class="capsule-name">{{ cap.name }}</h4>
          <p class="capsule-date">封存于 {{ formatDate(cap.sealDate) }}</p>
          <p class="capsule-countdown">{{ getCountdown(cap.openDate) }}</p>
          <div class="capsule-items">
            <span v-for="item in cap.items" :key="item.type" class="item-tag">{{ itemIcon(item.type) }}</span>
          </div>
          <div class="capsule-likes">❤️ {{ cap.likes || 0 }}</div>
        </div>
      </div>

      <div v-else class="empty-state">
        <p class="empty-icon">🏛️</p>
        <p>陈列馆还是空的，成为第一个封存时光的人吧</p>
        <el-button type="primary" @click="$router.push('/capsule')">去封存胶囊</el-button>
      </div>

      <div class="pagination-wrapper" v-if="!loadError && publicTotal > pageSize">
        <el-pagination background layout="prev, pager, next" :total="publicTotal" :page-size="pageSize" :current-page="currentPage" @current-change="changePage" />
      </div>

      <p v-if="!loadError && !publicLoading" class="gallery-footer">共 {{ publicTotal }} 个时光胶囊</p>
    </div>

    <!-- 详情弹窗 -->
    <el-dialog :visible.sync="detailVisible" :title="currentCap ? currentCap.name : ''" width="500px">
      <div v-if="currentCap" class="cap-detail">
        <p class="detail-seal">封存日期：{{ formatDate(currentCap.sealDate) }}</p>
        <p class="detail-open">开启日期：{{ formatDate(currentCap.openDate) }}</p>
        <p v-if="currentCap.locked">胶囊仍在封存中</p>
        <div v-else class="detail-items">
          <div v-for="(item, index) in currentCap.items" :key="index" class="detail-item">
            <span class="item-icon">{{ itemIcon(item.type) }}</span>
            <div class="item-content">
              <img v-if="capsuleImage(item)" :src="capsuleImage(item)" :alt="item.content || '胶囊照片'" class="capsule-photo" />
              <span>{{ item.content }}</span>
            </div>
          </div>
        </div>
        <el-button type="primary" :loading="liking" @click="likeCap(currentCap.id)">❤️ 点赞 {{ currentCap.likes || 0 }}</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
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
    changeYear() {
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
      const now = Date.now()
      const target = capsuleDate(openDate)?.getTime() || now
      const diff = target - now
      if (diff <= 0) return '已可开启'
      const days = Math.floor(diff / 86400000)
      return `还有 ${days} 天开启`
    },
    itemIcon(type) {
      const map = { photo: '📷', song: '🎵', word: '💬', secret: '🤫', wish: '🌟' }
      return map[type] || '📦'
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
          this.$set(this.currentCap, 'likes', result.likes)
          this.$set(this.currentCap, '_liked', result.liked)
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
.capsule-photo { display: block; max-width: 100%; max-height: 320px; margin-bottom: 8px; }
.item-content { min-width: 0; overflow-wrap: anywhere; }
.gallery-page { padding: 48px 0 80px; }
.filter-bar { text-align: center; margin-bottom: 32px; }
.gallery-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; }
.gallery-card { text-align: center; cursor: pointer; padding: 28px 20px; }
.capsule-icon { width: 64px; height: 64px; border-radius: 50%; margin: 0 auto 12px; display: flex; align-items: center; justify-content: center; font-size: 28px; }
.capsule-name { font-size: 16px; font-weight: 600; margin-bottom: 4px; }
.capsule-date, .capsule-countdown { font-size: 12px; color: @text-secondary; margin-bottom: 4px; }
.capsule-items { margin: 8px 0; }
.item-tag { font-size: 18px; margin: 0 4px; }
.capsule-likes { font-size: 13px; color: #F56C6C; }
.empty-state { text-align: center; padding: 80px 0; .empty-icon { font-size: 64px; margin-bottom: 16px; } p { color: @text-secondary; margin-bottom: 24px; } }
.pagination-wrapper { display: flex; justify-content: center; margin-top: 48px; }
.gallery-footer { text-align: center; color: @text-secondary; font-size: 14px; margin-top: 32px; }
.cap-detail { .detail-seal, .detail-open { font-size: 14px; color: @text-secondary; margin-bottom: 8px; } .detail-items { margin: 16px 0; } .detail-item { display: flex; gap: 8px; padding: 8px 0; border-bottom: 1px solid @border-color; .item-icon { font-size: 20px; } .item-content { font-size: 14px; color: @text-color; } } }
@media (max-width: @screen-md) { .gallery-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: @screen-sm) { .gallery-grid { grid-template-columns: 1fr; } }
</style>
