<template>
  <div class="container quote-page">
    <h1 class="page-title">今日句签</h1>
    <p class="page-subtitle">从今天的字里，挑一句带走。</p>
    <article ref="quoteCard" class="quote-card" :class="{ night: darkMode }">
      <header>
        <span>时空回廊</span>
        <svg width="45" height="14" viewBox="0 0 45 14" aria-hidden="true">
          <path d="M1 4q6-5 12 0t14 0 17 0M1 10q6-5 12 0t14 0 17 0" fill="none" stroke="#bb815e" />
        </svg>
        <time>{{ todayDate }}</time>
      </header>
      <div class="quote-content" aria-live="polite" aria-atomic="true">
        <p class="quote-text">{{ currentQuote.text }}</p>
        <p v-if="currentQuote.source" class="quote-source">—— {{ currentQuote.source }}</p>
      </div>
      <CoastPrint class="print" :edition="darkMode ? -1 : edition" />
    </article>
    <div class="quote-actions">
      <el-button :aria-pressed="isFavorite" @click="toggleFavorite">
        <AppIcon :name="isFavorite ? 'el-icon-star-on' : 'el-icon-star-off'" />
        {{ isFavorite ? '已收藏' : '收藏' }}
      </el-button>
      <el-button type="primary" @click="saveAsImage">
        <AppIcon name="el-icon-picture-outline" /> 保存图片
      </el-button>
      <el-button @click="copyQuote">
        <AppIcon name="el-icon-document-copy" /> 复制句子
      </el-button>
      <el-button @click="refreshQuote">
        <AppIcon name="el-icon-refresh" /> 换一句
      </el-button>
    </div>
    <section v-if="collectedQuotes.length" class="favorites-section">
      <div class="section-title">
        <h2>我的收藏</h2>
        <span>共 {{ collectedQuotes.length }} 条</span>
      </div>
      <ul>
        <li v-for="item in collectedQuotes" :key="item.index">
          <p class="favorite-text">{{ item.text }}</p>
          <div class="favorite-meta">
            <span>{{ item.source }}</span>
            <el-button link @click="removeFavorite(item.index)">取消收藏</el-button>
          </div>
        </li>
      </ul>
    </section>
    <p v-else class="empty-favorites">收藏过的句子，会留在这里。</p>
  </div>
</template>

<script>
import { mapState } from 'vuex'
import { getDailyQuote, getRandomQuote } from '@/utils/quotes'
import CoastPrint from '@/components/community/CoastPrint.vue'

export default {
  name: 'QuotePage',
  components: { CoastPrint },
  data() {
    return {
      currentQuote: { text: '', source: '', theme: '', index: -1 },
      edition: 0,
      todayDate: ''
    }
  },
  computed: {
    ...mapState('settings', ['collectedQuotes', 'darkMode']),
    isFavorite() {
      if (!this.currentQuote || this.currentQuote.index < 0) return false
      return this.collectedQuotes.some(q => q.index === this.currentQuote.index)
    }
  },
  mounted() {
    const today = new Date()
    this.todayDate = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`
    this.currentQuote = getDailyQuote(today)
    this.edition = this.currentQuote.index
  },
  methods: {
    refreshQuote() {
      this.currentQuote = getRandomQuote(this.currentQuote.index)
      this.edition++
    },

    // 切换收藏状态
    toggleFavorite() {
      // 构造传给 store 的句签对象（包含 index 供 store 匹配）
      const quoteObj = {
        text: this.currentQuote.text,
        source: this.currentQuote.source,
        theme: this.currentQuote.theme || 'hope',
        index: this.currentQuote.index
      }
      this.$store.dispatch('settings/toggleQuoteFavorite', quoteObj)
    },

    // 取消收藏（从收藏列表中移除）
    removeFavorite(quoteIndex) {
      // 构造一个包含 index 的对象，store 会根据 index 匹配并移除
      const quoteObj = {
        text: '',
        source: '',
        index: quoteIndex
      }
      this.$store.dispatch('settings/toggleQuoteFavorite', quoteObj)
    },

    // 保存为图片
    async saveAsImage() {
      try {
        const card = this.$refs.quoteCard
        if (!card) return

        this.$message.info('正在生成图片...')

        const { default: html2canvas } = await import('html2canvas')
        const canvas = await html2canvas(card, {
          backgroundColor: null,
          scale: 2,
          useCORS: true,
          logging: false
        })

        const link = document.createElement('a')
        link.download = `句签-${this.currentQuote.index}-${Date.now()}.png`
        link.href = canvas.toDataURL('image/png')
        link.click()

        this.$message.success('图片已保存')
      } catch (error) {
        console.error('保存图片失败', error)
        this.$message.error('保存图片失败，请重试')
      }
    },

    // 复制句子到剪贴板
    copyQuote() {
      const text = this.currentQuote.source
        ? `${this.currentQuote.text} —— ${this.currentQuote.source}`
        : this.currentQuote.text

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          this.$message.success('已复制到剪贴板')
        }).catch(() => {
          this.fallbackCopy(text)
        })
      } else {
        this.fallbackCopy(text)
      }
    },

    // 兼容性复制（降级方案）
    fallbackCopy(text) {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      textarea.style.left = '-9999px'
      document.body.appendChild(textarea)
      textarea.select()
      try {
        document.execCommand('copy')
        this.$message.success('已复制到剪贴板')
      } catch {
        this.$message.error('复制失败')
      }
      document.body.removeChild(textarea)
    }
  }
}
</script>

<style lang="less" scoped>
.quote-page {
  max-width: 880px;
  padding-block: clamp(28px, 4vw, 52px) 72px;
  color: var(--tc-ink);
}
.page-subtitle { margin-bottom: 28px; }
// 导出时用确定的纸张与墨色，避免画布库解析 CSS 颜色函数失败。
.quote-card {
  background: #fffaf0;
  color: #1d4446;
  border-radius: 7px;
  border: 1px solid #dbd3c1;
  overflow: hidden;
  box-shadow: 0 8px 26px #5247320c;
  &.night { background: #1c3441; color: #f6f0df; border-color: #435864; }
}
header {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  font: 14px/1.6 Georgia, var(--tc-serif);
  letter-spacing: .1em;
  padding-top: clamp(24px, 4vw, 42px);
}
.quote-content {
  padding: clamp(26px, 4vw, 44px) 10% 8px;
  text-align: center;
  overflow-wrap: anywhere;
}
.quote-text {
  font: 600 clamp(22px, 3.4vw, 34px)/1.75 var(--tc-serif);
  letter-spacing: .035em;
  text-wrap: balance;
}
.quote-source { margin-top: 20px; font: 16px/1.6 var(--tc-serif); }
.print { display: block; width: 100%; height: auto; }
.quote-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin: 24px 0 40px;
  .el-button { gap: 6px; margin: 0; min-height: 44px; }
  .app-icon { margin-right: 6px; font-size: 17px; }
  [aria-pressed=true] { color: var(--seal); border-color: var(--seal); }
}
.favorites-section {
  .section-title, .favorite-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
    color: var(--tc-muted);
  }
  h2 { color: var(--tc-ink); font: 600 22px/1.5 var(--tc-serif); }
  ul { list-style: none; margin-top: 14px; }
  li { padding: 20px 0 10px; border-top: 1px solid var(--tc-edge); }
  .favorite-text { font: 18px/1.8 var(--tc-serif); }
  .favorite-meta .el-button { min-height: 44px; color: var(--tc-muted); }
  .favorite-meta .el-button:hover { color: var(--seal); }
}
.empty-favorites { color: var(--tc-muted); text-align: center; font-size: 14px; }
@media (max-width: 600px) {
  .quote-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .quote-actions .el-button { padding-inline: 6px; white-space: normal; height: auto; }
  .quote-content { padding-inline: 7%; }
  .quote-source { font-size: 15px; }
}
</style>
