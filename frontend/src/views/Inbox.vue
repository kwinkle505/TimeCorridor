<template>
  <div class="inbox-page">
    <div class="container">
      <div class="inbox-heading">
        <div>
          <h1 class="page-title">我的时光信箱</h1>
          <p class="page-subtitle">回看写过的信和收到的回信</p>
        </div>
        <el-button type="primary" icon="el-icon-edit" @click="$router.push('/write')">写一封信</el-button>
      </div>

      <form class="inbox-filters" role="search" @submit.prevent="applyFilters">
        <el-input v-model="keyword" clearable maxlength="100" placeholder="搜索收件人、原信或回信" aria-label="搜索我的信件" @clear="applyFilters" />
        <el-select v-model="visibility" aria-label="信件可见范围" @change="applyFilters">
          <el-option label="全部信件" value="" />
          <el-option label="仅自己可见" value="private" />
          <el-option label="已公开" value="public" />
          <el-option label="等待送达" value="scheduled" />
          <el-option label="送达待查看" value="unread" />
        </el-select>
        <el-button native-type="submit" icon="el-icon-search">搜索</el-button>
      </form>
      <p v-if="unreadDeliveries" class="delivery-notice" role="status">
        {{ unreadDeliveries }} 封定时信已送达。 <el-button link @click="showUnread">查看待读</el-button>
      </p>

      <p v-if="loading" class="inbox-status" role="status">正在加载信件…</p>
      <div v-else-if="listError" class="inbox-status" role="alert">
        <p>{{ listError }}</p>
        <el-button @click="loadLetters">重试</el-button>
      </div>
      <div v-else-if="!letters.length" class="inbox-status card">
        <p>{{ appliedKeyword || visibility ? '没有符合条件的信件' : '信箱还是空的' }}</p>
        <el-button v-if="appliedKeyword || visibility" link @click="clearFilters">查看全部信件</el-button>
        <router-link v-else to="/write">写下第一封信</router-link>
      </div>
      <ul v-else class="letter-list" aria-label="我的信件">
        <li v-for="letter in letters" :key="letter.id" class="card">
          <router-link :to="letterLink(letter.id)" class="letter-entry">
            <div class="letter-entry-header">
              <strong>写给{{ letter.recipient || '未来' }}</strong>
              <el-tag size="small" :type="letter.locked ? 'warning' : (letter.is_public ? 'success' : 'info')">
                {{ letterStatus(letter) }}
              </el-tag>
            </div>
            <p class="letter-preview">{{ letter.locked ? '封存中，到期即可打开' : letter.content }}</p>
            <span class="letter-date">{{ letter.deliver_on ? letter.deliver_on + ' 投递' : letterDate(letter) }}<span v-if="letter.reply"> · 有回信</span></span>
          </router-link>
        </li>
      </ul>

      <div v-if="!listError && total > pageSize" class="inbox-pagination">
        <el-pagination :current-page="page" :page-size="pageSize" :total="total" :pager-count="5" layout="prev, pager, next" background @current-change="changePage" />
      </div>

      <el-dialog :model-value="Boolean(selectedId)" title="我的信件" width="min(94vw, 640px)" @close="closeLetter">
        <p v-if="detailLoading" role="status">正在打开信件…</p>
        <div v-else-if="detailError" role="alert">
          <p>{{ detailError }}</p>
          <el-button @click="loadLetter(selectedId)">重试</el-button>
        </div>
        <article v-else-if="selected">
          <h2>写给{{ selected.recipient || '未来' }}</h2>
          <p class="letter-date">{{ letterDate(selected) }} · {{ letterStatus(selected) }}</p>
          <section v-if="selected.locked" class="letter-text">
            <h3>等待送达</h3>
            <p>这封信将在 {{ selected.deliver_on }} 投递到你的时光信箱。</p>
          </section>
          <section v-else class="letter-text">
            <h3>原信</h3>
            <p v-if="selected.salutation">{{ selected.salutation }}</p>
            <p>{{ selected.content }}</p>
          </section>
          <section v-if="selected.reply" class="letter-text">
            <h3>回信</h3>
            <p>{{ selected.reply }}</p>
          </section>
          <p v-if="selected.moderation_reason" class="letter-text">管理员已下架公开展示。原因：{{ selected.moderation_reason }}</p>
          <div class="letter-actions">
            <el-button v-if="selected.is_public" size="small" :disabled="saving" @click="changeVisibility(false)">设为私密</el-button>
            <el-button v-else-if="!selected.locked && !selected.moderation_reason" type="primary" size="small" :disabled="saving" @click="changeVisibility(true)">公开到故事墙</el-button>
            <el-button type="danger" plain size="small" :disabled="saving" @click="deleteLetter">删除信件</el-button>
          </div>
        </article>
      </el-dialog>
    </div>
  </div>
</template>

<script>
import { letterApi } from '@/api'
import { formatDate } from '@/utils/helpers'
import { mapState, mapActions } from 'vuex'

export default {
  name: 'Inbox',
  data() {
    return {
      letters: [],
      total: 0,
      page: 1,
      pageSize: 12,
      keyword: '',
      appliedKeyword: '',
      visibility: '',
      listRequest: 0,
      loading: false,
      listError: '',
      selected: null,
      detailRequest: 0,
      detailLoading: false,
      detailError: '',
      saving: false
    }
  },
  computed: {
    ...mapState('letter', ['unreadDeliveries']),
    selectedId() { return this.$route.query.letter || null }
  },
  watch: {
    selectedId: {
      immediate: true,
      handler(id) { this.loadLetter(id) }
    }
  },
  mounted() {
    this.loadLetters()
    this.refreshDeliveries()
    window.addEventListener('focus', this.refreshInbox)
  },
  beforeUnmount() {
    window.removeEventListener('focus', this.refreshInbox)
  },
  methods: {
    ...mapActions('letter', ['refreshDeliveries', 'readDelivery']),
    refreshInbox() {
      this.loadLetters()
      if (this.selectedId) this.loadLetter(this.selectedId)
    },
    showUnread() {
      this.visibility = 'unread'
      this.applyFilters()
    },
    letterStatus(letter) {
      if (letter.moderation_reason) return '已下架 · 仅自己可见'
      if (letter.locked) return '等待送达'
      if (letter.unread) return '待查看'
      return letter.is_public ? '已公开' : '仅自己可见'
    },
    letterDate(letter) {
      return letter.write_date || formatDate(letter.created_at, 'YYYY-MM-DD')
    },
    letterLink(id) {
      return { name: 'Inbox', query: { ...this.$route.query, letter: String(id) } }
    },
    closeLetter() {
      if (!this.selectedId) return
      const query = { ...this.$route.query }
      delete query.letter
      this.$router.replace({ name: 'Inbox', query })
    },
    applyFilters() {
      this.appliedKeyword = this.keyword.trim()
      this.page = 1
      this.loadLetters()
    },
    clearFilters() {
      this.keyword = ''
      this.visibility = ''
      this.applyFilters()
    },
    changePage(page) {
      if (page === this.page) return
      this.page = page
      this.loadLetters()
    },
    async loadLetters() {
      const request = ++this.listRequest
      this.loading = true
      this.listError = ''
      try {
        const { list, total } = await letterApi.getMyLetters({
          page: this.page, size: this.pageSize, q: this.appliedKeyword, visibility: this.visibility
        })
        if (this.listRequest !== request) return
        const lastPage = Math.max(1, Math.ceil(total / this.pageSize))
        if (this.page > lastPage) {
          this.page = lastPage
          return this.loadLetters()
        }
        this.letters = list
        this.total = total
      } catch (err) {
        if (this.listRequest === request) this.listError = err.message || '无法加载信箱'
      } finally {
        if (this.listRequest === request) this.loading = false
      }
    },
    async loadLetter(id) {
      const request = ++this.detailRequest
      this.selected = null
      this.detailError = ''
      this.detailLoading = Boolean(id)
      if (!id) return
      try {
        if (!/^[1-9]\d*$/.test(id)) throw new Error('信件不存在')
        const letter = await letterApi.getMyLetter(id)
        if (this.detailRequest !== request) return
        this.selected = letter
        if (letter.unread) {
          try {
            await this.readDelivery(letter.id)
            if (this.selected?.id === letter.id) this.selected.unread = false
            await this.loadLetters()
          } catch {
            this.refreshDeliveries()
          }
        }
      } catch (err) {
        if (this.detailRequest === request) this.detailError = err.message || '无法打开信件'
      } finally {
        if (this.detailRequest === request) this.detailLoading = false
      }
    },
    async changeVisibility(isPublic) {
      const id = this.selected?.id
      if (!id || this.saving) return
      this.saving = true
      try {
        if (isPublic) {
          try {
            await this.$confirm('访客将能在故事墙看到原信和回信。', '公开信件', {
              confirmButtonText: '公开', cancelButtonText: '取消', type: 'warning'
            })
          } catch {
            return
          }
        }
        await letterApi.updatePublic(id, isPublic)
        if (this.selected?.id === id) this.selected.is_public = Number(isPublic)
        await this.loadLetters()
        this.$message.success(isPublic ? '信件已公开' : '信件已设为私密')
      } catch (err) {
        this.$message.error(err.message || '无法修改公开状态')
      } finally {
        this.saving = false
      }
    },
    async deleteLetter() {
      const id = this.selected?.id
      if (!id || this.saving) return
      this.saving = true
      try {
        try {
          await this.$confirm('原信和回信将一并删除，此操作无法恢复。', '删除信件', {
            confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning'
          })
        } catch {
          return
        }
        await letterApi.deleteLetter(id)
        this.refreshDeliveries()
        if (this.selected?.id === id) this.closeLetter()
        await this.loadLetters()
        this.$message.success('信件已删除')
      } catch (err) {
        this.$message.error(err.message || '无法删除信件')
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style lang="less" scoped>
.inbox-page { padding: 48px 0 80px; }
.inbox-heading { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; }
.inbox-heading .page-title, .inbox-heading .page-subtitle { text-align: left; }
.inbox-filters { display: grid; grid-template-columns: minmax(0, 1fr) 145px auto; gap: 10px; margin-bottom: 24px; }
.inbox-status, .inbox-pagination { text-align: center; padding: 24px 12px; }
.delivery-notice { border: 1px solid @border-color; border-radius: 10px; padding: 6px 12px; margin: 0 0 14px; }
.letter-list { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.letter-entry { display: block; padding: 20px; color: inherit; }
.letter-entry:focus-visible { outline: 2px solid @primary-color; outline-offset: 2px; }
.letter-entry-header, .letter-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.letter-entry-header { justify-content: space-between; }
.letter-preview { margin: 12px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: @text-secondary; }
.letter-date { font-size: 13px; color: @text-secondary; }
.letter-text { margin: 22px 0; overflow-wrap: anywhere; }
.letter-text p { white-space: pre-wrap; font: 17px/1.95 'Songti SC', SimSun, serif; }
.letter-list .card { background: var(--paper); border-left: 3px solid var(--seal); overflow: hidden; }
.letter-entry-header strong { overflow-wrap: anywhere; }
.dark-mode .letter-preview, .dark-mode .letter-date { color: #c9c1b7; }
@media (prefers-reduced-motion: no-preference) {
  .letter-text { transform-origin: top; animation: unfold 450ms ease-out; }
}
@keyframes unfold {
  from { opacity: 0; transform: perspective(700px) rotateX(-18deg) translateY(-8px); }
  to { opacity: 1; transform: perspective(700px) rotateX(0); }
}
.letter-actions .el-button { margin: 0; }
@media (max-width: 600px) {
  .inbox-page { padding-top: 32px; }
  .inbox-filters { grid-template-columns: minmax(0, 1fr) auto; }
  .inbox-filters .el-input { grid-column: 1 / -1; }
  .letter-list { grid-template-columns: minmax(0, 1fr); }
}
</style>
