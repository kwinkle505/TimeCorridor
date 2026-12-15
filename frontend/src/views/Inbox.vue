<template>
  <div class="inbox-page">
    <div class="container">
      <div class="inbox-heading">
        <div>
          <h1 class="page-title">我的时光信箱</h1>
          <p class="page-subtitle">回看写过的信和收到的回信</p>
        </div>
        <el-button type="primary" @click="$router.push('/write')"><AppIcon name="el-icon-edit" />写一封信</el-button>
      </div>

      <form class="inbox-filters" role="search" @submit.prevent="applyFilters">
        <el-input v-model="keyword" clearable maxlength="100" placeholder="搜索收件人、原信或回信" aria-label="搜索我的信件" @clear="applyFilters" />
        <el-select v-model="visibility" placeholder="全部信件" :empty-values="[null, undefined]" aria-label="信件可见范围" @change="applyFilters">
          <el-option label="全部信件" value="" />
          <el-option label="仅自己可见" value="private" />
          <el-option label="已公开" value="public" />
          <el-option label="等待送达" value="scheduled" />
          <el-option label="已送达待拆封" value="unread" />
        </el-select>
        <el-button native-type="submit"><AppIcon name="el-icon-search" />搜索</el-button>
      </form>
      <p v-if="unreadDeliveries" class="delivery-notice" role="status">
        {{ unreadDeliveries }} 封定时信等你拆开。 <el-button link @click="showUnread">查看信封</el-button>
      </p>

      <p v-if="loading" class="inbox-status" role="status">正在加载信件…</p>
      <div v-else-if="listError" class="inbox-status" role="alert">
        <p>{{ listError }}</p>
        <el-button @click="loadLetters">重试</el-button>
      </div>
      <div v-else-if="!letters.length" class="inbox-status empty-inbox">
        <LetterStamp v-if="!appliedKeyword && !visibility" />
        <p>{{ appliedKeyword || visibility ? '没有符合条件的信件' : '信箱还是空的' }}</p>
        <el-button v-if="appliedKeyword || visibility" link @click="clearFilters">查看全部信件</el-button>
        <router-link v-else to="/write">写下第一封信</router-link>
      </div>
      <ul v-else class="letter-list" aria-label="我的信件">
        <li v-for="letter in letters" :key="letter.id" :class="{ arrived: letter.unread }">
          <router-link :to="letterLink(letter.id)" class="letter-entry">
            <div class="letter-entry-header">
              <strong>写给{{ letter.recipient || '未来' }}</strong>
              <span class="visibility" :class="{ visible: letter.is_public }">
                {{ letterStatus(letter) }}
              </span>
            </div>
            <p v-if="letter.unread" class="letter-preview"><AppIcon name="el-icon-message" /> {{ letterDate(letter) }} 封存的信到了</p>
            <p v-else class="letter-preview">{{ letter.locked ? '封存中，到期即可打开' : letter.content }}</p>
            <div class="letter-foot">
              <span class="letter-date">{{ letter.deliver_on ? letter.deliver_on + ' 投递' : letterDate(letter) }}<span v-if="letter.reply"> · {{ letter.reply_source === 'ai' ? 'AI 回信' : '有回信' }}</span></span>
              <AppIcon name="el-icon-right" />
            </div>
          </router-link>
        </li>
      </ul>

      <div v-if="!listError && total > pageSize" class="inbox-pagination">
        <el-pagination :current-page="page" :page-size="pageSize" :total="total" :pager-count="5" layout="prev, pager, next" background @current-change="changePage" />
      </div>

      <el-dialog :model-value="Boolean(selectedId)" class="letter-dialog" :title="selected?.locked ? '等待送达' : selected?.unread ? '有一封信到了' : '我的信件'" width="min(96vw, 768px)" destroy-on-close @close="closeLetter">
        <p v-if="detailLoading" role="status">正在打开信件…</p>
        <div v-else-if="detailError" role="alert">
          <p>{{ detailError }}</p>
          <el-button @click="loadLetter(selectedId)">重试</el-button>
        </div>
        <article v-else-if="selected" :key="selected.id">
          <DeliveryEnvelope v-if="selected.locked || selected.unread" :letter="selected" :sent="letterDate(selected)"
            :opening="opening" :error="openError" @open="openDelivery" />
          <div v-else ref="openedLetter" tabindex="-1" role="region" aria-label="信件正文">
            <LetterReply :letter="selected" />
          </div>
          <p v-if="selected.moderation_reason" class="letter-text">管理员已下架公开展示。原因：{{ selected.moderation_reason }}</p>
          <div class="letter-actions">
            <router-link to="/write"><AppIcon name="el-icon-edit" />再写一封</router-link>
            <el-button v-if="selected.is_public" link :disabled="saving" @click="changeVisibility(false)">设为私密</el-button>
            <el-button v-else-if="!selected.locked && !selected.unread && !selected.moderation_reason" link :disabled="saving" @click="changeVisibility(true)">公开到故事墙</el-button>
            <details>
              <summary>管理信件 <AppIcon name="el-icon-arrow-down" /></summary>
              <el-button type="danger" link :disabled="saving || opening" @click="deleteLetter">删除信件</el-button>
            </details>
          </div>
        </article>
      </el-dialog>
    </div>
  </div>
</template>

<script>
import LetterReply from '@/components/letter/LetterReply.vue'
import DeliveryEnvelope from '@/components/letter/DeliveryEnvelope.vue'
import LetterStamp from '@/components/letter/LetterStamp.vue'
import { confirmPublish } from '@/components/letter/confirmPublish'
import { letterApi } from '@/api'
import { formatDate } from '@/utils/helpers'
import { mapState, mapActions } from 'vuex'

export default {
  name: 'Inbox',
  components: { LetterReply, DeliveryEnvelope, LetterStamp },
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
      opening: false,
      openError: '',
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
    this.detailRequest++
    this.listRequest++
    window.removeEventListener('focus', this.refreshInbox)
  },
  methods: {
    ...mapActions('letter', ['refreshDeliveries', 'readDelivery']),
    refreshInbox() {
      this.loadLetters()
      if (this.selectedId && !this.opening && !this.saving) this.loadLetter(this.selectedId)
    },
    showUnread() {
      this.visibility = 'unread'
      this.applyFilters()
    },
    letterStatus(letter) {
      if (letter.moderation_reason) return '已下架 · 仅自己可见'
      if (letter.locked) return '等待送达'
      if (letter.unread) return '待拆封'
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
      this.opening = false
      this.openError = ''
      this.detailError = ''
      this.detailLoading = Boolean(id)
      if (!id) return
      try {
        if (!/^[1-9]\d*$/.test(id)) throw new Error('信件不存在')
        const letter = await letterApi.getMyLetter(id)
        if (this.detailRequest !== request) return
        this.selected = letter
      } catch (err) {
        if (this.detailRequest === request) this.detailError = err.message || '无法打开信件'
      } finally {
        if (this.detailRequest === request) this.detailLoading = false
      }
    },
    async openDelivery() {
      if (!this.selected?.unread || this.opening || this.saving) return
      const request = this.detailRequest
      const id = this.selected.id
      this.opening = true
      this.openError = ''
      try {
        const letter = await this.readDelivery(id)
        if (this.$route.name === 'Inbox') this.loadLetters()
        if (request !== this.detailRequest) return
        if (letter?.id !== id || letter.unread || letter.locked) throw new Error('暂时无法打开，请重试')
        this.selected = letter
        await this.$nextTick()
        if (request === this.detailRequest) this.$refs.openedLetter?.focus()
      } catch (err) {
        if (request === this.detailRequest) this.openError = err.response?.data?.message || '未能取回信件，请再试一次。'
      } finally {
        if (request === this.detailRequest) this.opening = false
      }
    },
    async changeVisibility(isPublic) {
      const id = this.selected?.id
      if (!id || this.saving) return
      this.saving = true
      try {
        if (isPublic) {
          try {
            await confirmPublish(this.selected)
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
          await this.$confirm(this.selected.deliver_on ? '这封定时信将被删除，无法恢复。' : '原信和回信将一并删除，此操作无法恢复。', '删除信件', {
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
.inbox-heading .page-subtitle { margin: 0; }
.inbox-heading .el-button, .inbox-filters .el-button { min-height: 44px; padding-inline: 20px; }
.inbox-heading .app-icon, .inbox-filters .app-icon { margin-right: 7px; }
.inbox-filters { display: grid; grid-template-columns: minmax(0, 1fr) 165px auto; gap: 10px; margin-bottom: 28px; }
.inbox-filters :deep(.el-select__wrapper) { min-height: 44px; }
.inbox-filters :deep(.el-input__inner) { font-size: 16px; }
.inbox-status, .inbox-pagination { text-align: center; padding: 24px 12px; }
.empty-inbox { padding-block: 52px; border-block: 1px solid var(--tc-edge); color: var(--tc-ink); }
.empty-inbox .letter-stamp { width: min(138px, 56%); }
.empty-inbox p { font: 600 20px/1.6 var(--tc-serif); margin-block: 10px; }
.empty-inbox a { display: inline-block; min-height: 44px; padding-block: 9px; color: var(--tc-teal); text-decoration: underline; text-underline-offset: 5px; }
.delivery-notice { border-left: 3px solid var(--seal); padding: 8px 16px; margin: 0 0 18px; background: var(--tc-paper); color: var(--tc-ink); }
.delivery-notice .el-button { min-height: 40px; color: var(--tc-teal); text-decoration: underline; text-underline-offset: 4px; }
.letter-list { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.letter-entry {
  display: flex; flex-direction: column; height: 100%; padding: 22px 26px 16px;
  background: var(--tc-paper); color: var(--tc-ink);
  border: 1px solid var(--tc-edge); border-radius: 8px;
  box-shadow: 0 4px 16px #21352e08;
}
.letter-entry:focus-visible { outline: 2px solid var(--tc-teal); outline-offset: 2px; }
.letter-entry:hover { border-color: var(--tc-teal); }
.letter-entry-header, .letter-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.letter-entry-header { flex-wrap: wrap; }
.letter-entry-header strong {
  color: var(--tc-ink); font: 600 20px/1.45 var(--tc-serif); overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.visibility { font-size: 13px; color: var(--tc-muted); }
.visibility.visible { color: var(--tc-teal); }
.arrived .visibility { color: var(--seal); }
.arrived .visibility::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 6px; vertical-align: 1px; background: currentColor; border-radius: 50%; }
.letter-preview { margin: 16px 0 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--tc-muted); font: 17px/1.8 var(--tc-serif); }
.letter-foot { border-top: 1px dashed var(--tc-edge); padding-top: 13px; margin-top: auto; color: var(--tc-muted); }
.letter-foot .app-icon { flex: none; color: var(--tc-teal); font-size: 18px; }
.letter-date { font-size: 13px; overflow-wrap: anywhere; }
.letter-text { margin: 22px 0; overflow-wrap: anywhere; }
.letter-list .arrived .letter-preview { display: flex; gap: 8px; align-items: center; color: var(--seal); white-space: normal; overflow-wrap: anywhere; }
.letter-list .arrived .letter-entry { border-color: var(--seal); }
.envelope + .letter-actions details { flex-basis: auto; }
@media (max-width: 800px) {
  .letter-list { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .letter-entry { padding: 18px; }
}
@media (max-width: 600px) {
  .inbox-page { padding-top: 32px; }
  .inbox-filters { grid-template-columns: minmax(0, 1fr) auto; }
  .inbox-filters .el-input { grid-column: 1 / -1; }
  .letter-entry-header strong { font-size: 18px; }
  .inbox-filters { margin-bottom: 20px; }
  .inbox-pagination { padding-inline: 0; }
  .inbox-pagination :deep(.el-pagination) { justify-content: center; --el-pagination-button-width: 28px; }
  .inbox-pagination :deep(.el-pagination.is-background .el-pager li) { min-width: 28px; margin-inline: 2px; }
}
</style>
