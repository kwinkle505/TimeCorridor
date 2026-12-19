<template>
  <div class="write-page container">
    <h1 class="page-title">{{ replyText ? '来自十年后的回信' : savedLetter ? '投递回执' : '写一封信' }}</h1>
    <p v-if="!replyText" class="page-subtitle">{{ savedLetter ? '到约定的那天，再回来读它' : '有些话，写下来就好。' }}</p>

    <div v-if="!currentUser" class="auth-tip">
      <AppIcon name="el-icon-lock" style="font-size:48px;color:#D4926A" />
      <h2>需要登录</h2>
      <p>登录后，给你想念的人写封信</p>
      <el-button type="primary" @click="$router.push('/login')">去登录</el-button>
    </div>

    <template v-else>
      <SupportCard v-if="supportOpen" :key="support" :level="support" letter @close="closeHelp">
        <button v-if="support === 'check' && checkedRequest" type="button" class="resume-private" @click="resumePrivate">
          我现在安全，继续私密寄信
        </button>
      </SupportCard>
      <div v-if="pendingId" class="reply-error" role="status">
        <strong>{{ checking ? '正在核对这封信的投递结果…' : replyError }}</strong>
        <p>信纸还在这里。查询只核对投递记录，不会再寄一封。</p>
        <div class="recovery-actions">
          <el-button v-if="!checking" type="primary" @click="checkDelivery()">查询投递结果</el-button>
          <router-link :to="{ name: 'Inbox' }">去信箱看看</router-link>
        </div>
      </div>
      <div v-else-if="replyError && !showLoading" class="reply-error" role="alert">
        <strong>{{ replyError }}</strong>
        <p v-if="sendConflict">正文已保留，可以返回修改。</p>
        <p v-else>正文还在这里。可以先查看信箱，或保持原文不变再试一次。</p>
      </div>
      <LetterForm
        v-show="!showLoading && !savedLetter && !pendingId"
        ref="letterForm"
        @submit="handleSubmit"
        @recover="recoverPending"
        @writing="writing = $event"
        @reset="replyError = ''; supportOpen = false"
      />

      <p v-if="!showLoading && !savedLetter && !supportOpen && !pendingId" class="ai-note">
        即时回信由 AI 生成，不能替代专业帮助。<button type="button" @click="openHelp()">即时帮助</button>
      </p>
      <div v-if="showLoading" class="loading-section" role="status" aria-live="polite">
        <div class="loading-box">
          <svg class="post-route" viewBox="0 0 216 76" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round">
            <circle cx="8" cy="52" r="4" fill="var(--seal)" stroke="none" />
            <path d="M17 52C113 59 85-5 64 28S108 97 170 32" stroke-dasharray="4 5" stroke-width="1.4" />
            <path d="M170 17l40-11-15 35-8-13-6 5v-9z" fill="var(--tc-paper)" stroke-width="1.6" />
            <path d="M181 33l6-5 23-22-29 18z" fill="currentColor" />
          </svg>
          <p class="loading-text">{{ loadingText }}</p>
        </div>
      </div>

      <LetterReply
        v-if="savedLetter && replyText"
        :letter="savedLetter" fresh
        @share="handleShare"
        @reset="handleReset"
      />
      <div v-else-if="savedLetter && savedLetter.deliverOn" class="delivery-receipt" role="status">
        <LetterStamp :recipient="savedLetter.recipient" :year="savedLetter.deliverOn.slice(0,4)" />
        <h2>定时信已封存</h2>
        <p>{{ savedLetter.deliverOn }} 送到你的时光信箱，等你亲手拆开。</p>
        <div class="delivery-receipt-actions">
          <router-link class="el-button el-button--primary" :to="{ name: 'Inbox', query: { letter: String(savedLetter.id) } }">查看投递安排</router-link>
          <el-button @click="handleReset">再写一封</el-button>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import { mapActions, mapGetters } from 'vuex'
import { letterApi, tokenStorage } from '@/api'
import SupportCard from '@/components/common/SupportCard.vue'
import { supportLevel } from '../../../shared/support.mjs'
import LetterForm from '@/components/letter/LetterForm.vue'
import LetterReply from '@/components/letter/LetterReply.vue'
import LetterStamp from '@/components/letter/LetterStamp.vue'
import { confirmPublish } from '@/components/letter/confirmPublish'

export default {
  name: 'Write',
  inject: ['setLetterScene'],
  components: { LetterForm, LetterReply, LetterStamp, SupportCard },
  data() {
    return {
      writing: false,
      quietSend: false,
      showLoading: false,
      loadingText: '',
      replyText: '',
      support: '', supportOpen: false, checkedRequest: '',
      savedLetter: null,
      pendingId: '',
      checking: false,
      replyError: '',
      sendConflict: false,
      sharing: false
    }
  },
  computed: {
    ...mapGetters('auth', ['isLoggedIn']),
    letterScene() {
      if (this.supportOpen || (this.showLoading && this.quietSend)) return 'support'
      if (this.showLoading) return 'sending'
      return this.writing && !this.savedLetter ? 'writing' : 'idle'
    },
    currentUser() { return this.isLoggedIn ? this.$store.state.auth.user : null }
  },
  watch: {
    letterScene(scene) { this.setLetterScene(scene) }
  },
  mounted() {
    window.addEventListener('online', this.checkDelivery)
  },
  beforeUnmount() {
    window.removeEventListener('online', this.checkDelivery)
    clearTimeout(this.receiptTimer)
    this.pendingId = ''
    this.setLetterScene('idle')
  },
  beforeRouteLeave() {
    if (this.showLoading) {
      this.$message.info('正在保存，请稍等片刻')
      return false
    }
    return !this.$refs.letterForm?.draftFailed || window.confirm('草稿未保存，仍要离开吗？')
  },
  methods: {
    ...mapActions('letter', ['saveLetter', 'recoverLetter']),

    showLetter(letter) {
      this.pendingId = ''
      this.replyError = ''
      this.savedLetter = letter
      this.replyText = letter.reply || ''
      this.$refs.letterForm?.clearDraft()
    },
    recoverPending(id) {
      this.pendingId = id
      this.checkDelivery()
    },
    checkDelivery() {
      if (this.checking || !this.pendingId) return
      this.checking = true
      this.pollDelivery(this.pendingId, 0)
    },
    async pollDelivery(id, attempt) {
      this.receiptTimer = null
      try {
        const { status, letter } = await this.recoverLetter(id)
        if (id !== this.pendingId) return
        if (status === 'delivered') return this.showLetter(letter)
        // 请求可能仍在路上。短暂等待后再确认一次缺失的回执，绝不自动重投。
        if ((status === 'processing' && attempt < 15) || (status === 'missing' && !attempt)) {
          const delay = Math.min(4000, 800 * (attempt + 1))
          this.receiptTimer = setTimeout(() => this.pollDelivery(id, attempt + 1), delay)
          return
        }
        if (status === 'failed' || status === 'missing') {
          this.$refs.letterForm?.trackDelivery('')
          this.pendingId = ''
          this.replyError = status === 'failed' ? '这次没有寄出。' : '暂未查到投递记录，请先查看信箱。'
        } else {
          this.replyError = '这封信还在路上，稍后可以再查。'
        }
      } catch {
        if (id === this.pendingId) this.replyError = '暂时无法核对投递结果，请稍后再查。'
      } finally {
        if (!this.receiptTimer) this.checking = false
      }
    },

    openHelp(level = '', requestId = '') {
      this.checkedRequest = requestId
      this.support = level
      this.supportOpen = true
      this.$nextTick(() => this.$el.querySelector('.support')?.scrollIntoView({ block: 'nearest' }))
    },
    closeHelp() {
      this.supportOpen = false
      this.$refs.letterForm?.resumeWriting()
    },
    resumePrivate() {
      this.$refs.letterForm?.handleSubmit(this.checkedRequest)
    },
    async handleSubmit(formData) {
      if (this.showLoading || this.pendingId || this.savedLetter) return
      const session = this.$store.state.auth.token
      if (!session || session !== tokenStorage.getToken()) {
        this.$message.error('登录账号已变化，请刷新后再寄信')
        return
      }
      this.replyError = ''
      const level = supportLevel(formData.content, false, [formData.recipient, formData.salutation].join(' '))
      if (level && !(level === 'check' && formData.confirmedSafe && !formData.isPublic)) {
        return this.openHelp(level, formData.isPublic ? '' : formData.requestId)
      }
      this.supportOpen = false
      this.sendConflict = false
      this.quietSend = !!level
      this.$refs.letterForm.trackDelivery(formData.requestId)
      this.showLoading = true
      window.scrollTo(0, 0)
      this.loadingText = formData.deliverOn ? '正在封存信件…' : '等一封从十年后寄来的信…'
      const slow = formData.deliverOn ? undefined : setTimeout(() => {
        this.loadingText = '回信还在赶往今天的路上。你的原信还在。'
      }, 8000)
      try {
        this.showLetter(await this.saveLetter(formData))
      } catch (err) {
        const status = err.response?.status
        const knownFailure = status === 503 && err.response.data?.code === 503
        if (!status || status === 408 || (status >= 500 && !knownFailure)) {
          this.pendingId = formData.requestId
          this.replyError = '还没确认信件是否送达。'
          return
        }
        this.$refs.letterForm?.trackDelivery('')
        const support = err.response?.data?.data
        if (support?.source === 'support') return this.openHelp(support.level)
        this.sendConflict = status === 409
        this.replyError = err.response?.data?.message || '还没确认信件是否送达。'
      } finally {
        clearTimeout(slow)
        this.showLoading = false
      }
    },

    async handleShare() {
      const letter = this.savedLetter
      if (!letter?.id || this.sharing) return
      if (letter.isPublic) {
        this.$message.info('这封信已在故事墙公开')
        return
      }
      this.sharing = true
      try {
        try {
          await confirmPublish(letter)
        } catch {
          return
        }
        await letterApi.updatePublic(letter.id)
        letter.isPublic = true
        this.$message.success('已分享到故事墙')
      } catch (err) {
        this.$message.error(err.message || '分享失败，请重试')
      } finally {
        this.sharing = false
      }
    },

    handleReset() {
      this.showLoading = false
      this.replyText = ''
      this.savedLetter = null
      if (this.$refs.letterForm && this.$refs.letterForm.resetForm) {
        this.$refs.letterForm.resetForm()
        window.scrollTo(0, 0)
      }
    },
  }
}
</script>

<style lang="less" scoped>
.resume-private { background: var(--tc-paper); padding: 9px 14px; color: var(--tc-teal); border: 1px solid currentColor; border-radius: 8px; font: inherit; cursor: pointer; }
.ai-note { margin: 16px auto; text-align: center; font-size: 13px; color: var(--tc-muted); }
.ai-note button { border: none; background: transparent; font: inherit; color: var(--tc-teal); text-decoration: underline; text-underline-offset: 3px; min-height: 36px; cursor: pointer; }
.write-page { padding-block: 46px 80px; }
.page-subtitle { margin-bottom: 28px; }
.reply-error { max-width: 720px; margin: 0 auto 16px; padding: 16px 20px; border-left: 3px solid var(--seal); background: var(--paper); border-radius: 6px; }
.reply-error p { margin: 6px 0 0; font-size: 14px; }
.recovery-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 16px; margin-top: 14px; }
.recovery-actions a { color: var(--tc-teal); text-underline-offset: 3px; }
.loading-section { max-width: 500px; margin: 32px auto; }
.loading-box { text-align: center; padding: 40px 16px; color: var(--tc-ink); }
.post-route { width: min(216px, 90%); color: var(--tc-teal); }
@media (prefers-reduced-motion: no-preference) {
  .post-route path[stroke-dasharray] { animation: mailing 1.5s linear infinite; }
}
@keyframes mailing { to { stroke-dashoffset: -27; } }
.loading-text { font: 18px/1.8 var(--tc-serif); margin-top: 12px; }
.delivery-receipt {
  max-width: 570px;
  text-align: center;
  margin: 32px auto;
  padding: 30px 18px 36px;
  border: 1px solid var(--tc-edge);
  border-radius: 8px;
  background: var(--tc-paper);
}
.delivery-receipt .letter-stamp { width: 130px; margin-bottom: 10px; }
.delivery-receipt h2 { color: var(--tc-ink); font: 600 24px/1.4 var(--tc-serif); }
.delivery-receipt p { margin: 12px 0 18px; }
.delivery-receipt-actions { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; }
.delivery-receipt-actions .el-button { min-height: 44px; margin-left: 0; }
@media (max-width: @screen-sm) { .write-page { padding-top: 30px; padding-bottom: 50px; } }
</style>
