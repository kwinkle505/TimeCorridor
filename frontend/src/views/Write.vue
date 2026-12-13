<template>
  <div class="write-page container">
    <h1 class="page-title">{{ replyText ? '来自十年后的回信' : savedLetter ? '投递回执' : '写一封信' }}</h1>
    <p class="page-subtitle">{{ replyText ? 'AI 回信 · 原信和回信已存入信箱' : savedLetter ? '到约定的那天，再回来读它' : '有些话，写下来就好。' }}</p>

    <div v-if="!currentUser" class="auth-tip">
      <AppIcon name="el-icon-lock" style="font-size:48px;color:#D4926A" />
      <h2>需要登录</h2>
      <p>登录后可以写一封信寄给未来的自己</p>
      <el-button type="primary" @click="$router.push('/login')">去登录</el-button>
    </div>

    <template v-else>
      <div v-if="replyError && !showLoading" class="reply-error" role="alert">
        <strong>{{ replyError }}</strong>
        <p>信还在这里，尚未寄出。稍后可以重新寄出。</p>
      </div>
      <LetterForm
        v-show="!showLoading && !savedLetter"
        ref="letterForm"
        @submit="handleSubmit"
        @reset="replyError = ''"
      />

      <div v-if="showLoading" class="loading-section" role="status" aria-live="polite">
        <div class="loading-box card">
          <AppIcon name="el-icon-loading" />
          <p class="loading-text">{{ loadingText }}</p>
        </div>
      </div>

      <LetterReply
        v-if="savedLetter && replyText"
        :replyText="replyText"
        :original="savedLetter.content"
        :is-public="savedLetter.isPublic"
        :letter-id="savedLetter && savedLetter.id"
        @share="handleShare"
        @reset="handleReset"
      />
      <div v-else-if="savedLetter && savedLetter.deliverOn" class="delivery-receipt card" role="status">
        <h2>定时信已封存</h2>
        <p>{{ savedLetter.deliverOn }} 投递到你的时光信箱。</p>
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
import { getSigner, getFutureDate } from '@/utils/letterSignature'
import { letterApi, aiApi, tokenStorage } from '@/api'
import LetterForm from '@/components/letter/LetterForm.vue'
import LetterReply from '@/components/letter/LetterReply.vue'

async function generateAIReply(content, recipient, memory, note) {
  const signer = getSigner(recipient)
  const res = await aiApi.generateReply({ content, recipient, ...(note ? { note } : {}), ...(memory ? { memory } : {}) })
  if (res?.source !== 'ai' || typeof res.reply !== 'string') return ''
  const lines = res.reply.split(/\r?\n/)
  while (lines.length > 0) {
    const last = lines[lines.length - 1].trim()
    const signature = last.replace(/^[—–-]+\s*/, '')
    if (last === '' || signature === signer || signature.startsWith(signer + '，于')) {
      lines.pop()
    } else {
      break
    }
  }
  const cleanBody = lines.join('\n').trim()
  if (!cleanBody || /^(?:嘿，十年前的我|亲爱的孩子|老朋友|亲爱的你)[：:]$/.test(cleanBody)) return ''
  return cleanBody + '\n\n—— ' + signer + '，于' + getFutureDate()
}

export default {
  name: 'Write',
  components: { LetterForm, LetterReply },
  data() {
    return {
      showLoading: false,
      loadingText: '',
      replyText: '',
      savedLetter: null,
      replyError: '',
      sharing: false
    }
  },
  computed: {
    ...mapGetters('auth', ['isLoggedIn']),
    currentUser() { return this.isLoggedIn ? this.$store.state.auth.user : null }
  },
  beforeRouteLeave() {
    if (this.showLoading) {
      this.$message.info('正在保存，请稍等片刻')
      return false
    }
    return !this.$refs.letterForm?.draftFailed || window.confirm('草稿未保存，仍要离开吗？')
  },
  methods: {
    ...mapActions('letter', ['saveLetter']),

    async handleSubmit(formData, memory, note) {
      if (this.showLoading) return
      const session = this.$store.state.auth.token
      if (!session || session !== tokenStorage.getToken()) {
        this.$message.error('登录账号已变化，请刷新后再寄信')
        return
      }
      this.replyError = ''
      this.showLoading = true
      window.scrollTo(0, 0)
      this.loadingText = formData.deliverOn ? '正在封存信件…' : '正在等回信…'
      let waitingForReply = !formData.deliverOn
      const slow = waitingForReply && setTimeout(() => {
        this.loadingText = '回信还在路上，信纸上的字都还在。'
      }, 8000)
      try {
        const { content, recipient } = formData
        const reply = waitingForReply ? await generateAIReply(content, recipient, memory, note) : ''
        if (waitingForReply && !reply) {
          this.replyError = '这次没能收到完整的回信。'
          return
        }
        waitingForReply = false
        clearTimeout(slow)
        if (session !== tokenStorage.getToken()) throw new Error('登录账号已变化，信件未保存')
        this.loadingText = '正在保存信件…'
        this.savedLetter = await this.saveLetter({ ...formData, reply })
        if (!this.savedLetter) throw new Error('保存信件失败，请重试')
        this.$refs.letterForm?.clearDraft()
        this.replyText = reply
      } catch (err) {
        if (waitingForReply) {
          this.replyError = err.response?.data?.message || '暂时没能收到回信。'
        } else {
          this.$message.error(err.message || '保存信件失败，请重试')
        }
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
          await this.$confirm('公开后，访客可以阅读原信和回信。确定公开吗？', '分享到故事墙', {
            confirmButtonText: '公开信件', cancelButtonText: '取消', type: 'warning'
          })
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
.write-page { padding-block: 32px 80px; }
.page-title { font-family: 'Songti SC', SimSun, serif; color: #57372a; }
.dark-mode .page-title { color: @dark-text-color; }
.page-subtitle { margin-bottom: 24px; }
.reply-error { max-width: 720px; margin: 0 auto 16px; padding: 16px 20px; border-left: 3px solid var(--seal); background: var(--paper); border-radius: 6px; }
.reply-error p { margin: 6px 0 0; font-size: 14px; }
.loading-section { max-width: 500px; margin: 32px auto; }
.loading-box { text-align: center; padding: 40px 20px; }
.loading-box > i { font-size: 23px; color: @accent-color; }
.loading-text { font-size: 17px; margin-top: 10px; }
.delivery-receipt { max-width: 570px; text-align: center; margin: 32px auto; }
.delivery-receipt p { margin: 12px 0 18px; }
.delivery-receipt-actions { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; }
.delivery-receipt-actions .el-button { margin-left: 0; }
@media (max-width: @screen-sm) { .write-page { padding-top: 30px; padding-bottom: 50px; } }
</style>
