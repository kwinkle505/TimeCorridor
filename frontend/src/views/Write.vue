<template>
  <div class="write-page container">
    <h1 class="page-title">{{ replyText ? '来自十年后的回信' : savedLetter ? '投递回执' : '写一封信' }}</h1>
    <p class="page-subtitle">{{ replyText ? (source === 'ai' ? 'AI 生成 · 原信和回信已存入信箱' : '本次使用备用模板 · 原信和回信已存入信箱') : savedLetter ? '到约定的那天，再回来读它' : '现在读一封 AI 回信，或留到未来再拆开' }}</p>

    <div v-if="!currentUser" class="auth-tip">
      <AppIcon name="el-icon-lock" style="font-size:48px;color:#D4926A" />
      <h2>需要登录</h2>
      <p>登录后可以写一封信寄给未来的自己</p>
      <el-button type="primary" @click="$router.push('/login')">去登录</el-button>
    </div>

    <template v-else>
      <LetterForm
        v-show="!showLoading && !savedLetter"
        ref="letterForm"
        @submit="handleSubmit"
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
import { generateReply as generateTemplateReply, getGreeting, getSigner, getFutureDate } from '@/utils/replyTemplates'
import { letterApi, aiApi, tokenStorage } from '@/api'
import LetterForm from '@/components/letter/LetterForm.vue'
import LetterReply from '@/components/letter/LetterReply.vue'

async function generateAIReply(content, recipient, moods, types, memory, tone, note, style) {
  const greeting = getGreeting(recipient)
  const signer = getSigner(recipient)
  let body = ''
  let source = 'template'
  try {
    const res = await aiApi.generateReply({ content, recipient, moods, types, tone, ...(style?.length ? { style } : {}), ...(note ? { note } : {}), ...(memory ? { memory } : {}) })
    if (res && res.reply) {
      body = res.reply
      source = res.source === 'template' ? 'template' : 'ai'
    }
  } catch (err) {
    console.error('[AI] 后端 API 调用失败，将降级到模板引擎:', err.message)
  }
  const fallback = () => ({ reply: generateTemplateReply(content, recipient, moods, types), source: 'template' })
  if (!body) return fallback()
  const lines = body.split(/\r?\n/)
  const shortGreeting = /^(?:展信安|你好|hi|hello|嘿|喂)[，,。！？!?:：]?$/i
  const addressedGreeting = /^(?:嘿[，,]\s*)?(?:十年前的我|亲爱的[^，,。！？?!:：]{0,16}|宝贝|老朋友|兄弟|姐妹)[：:]$/
  while (lines.length > 0) {
    const first = lines[0].trim()
    if (first === '' || first === greeting || shortGreeting.test(first) || addressedGreeting.test(first)) {
      lines.shift()
    } else {
      break
    }
  }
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
  if (!cleanBody) return fallback()
  return { source, reply: greeting + '\n\n' + cleanBody + '\n\n—— ' + signer + '，于' + getFutureDate() }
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
      source: '',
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

    async handleSubmit(formData, memory, tone, note, style) {
      if (this.showLoading) return
      const session = this.$store.state.auth.token
      if (!session || session !== tokenStorage.getToken()) {
        this.$message.error('登录账号已变化，请刷新后再寄信')
        return
      }
      this.showLoading = true
      window.scrollTo(0, 0)
      this.loadingText = formData.deliverOn ? '正在封存信件…' : '正在生成回信…'
      try {
        const { content, recipient, moods, types } = formData
        const { reply, source } = formData.deliverOn ? { reply: '', source: '' } : await generateAIReply(content, recipient, moods, types, memory, tone, note, style)
        if (session !== tokenStorage.getToken()) throw new Error('登录账号已变化，信件未保存')
        this.loadingText = '正在保存信件…'
        this.savedLetter = await this.saveLetter({ ...formData, reply })
        if (!this.savedLetter) throw new Error('保存信件失败，请重试')
        this.$refs.letterForm?.clearDraft()
        this.source = source
        this.replyText = reply
      } catch (err) {
        this.$message.error(err.message || '保存信件失败，请重试')
      } finally {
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
