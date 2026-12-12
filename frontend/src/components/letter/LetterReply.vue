<template>
  <div class="letter-reply">
    <button v-if="original" type="button" class="compare" :aria-expanded="compare" @click="compare = !compare">
      {{ compare ? '收起原信' : '对照原信' }}
    </button>
    <div :class="{ paired: compare }">
      <article v-if="compare" class="reply-paper original">
        <h2>写信的那天</h2>
        <p class="reply-text">{{ original }}</p>
      </article>
      <article ref="paper" class="reply-paper">
        <h2>时空回廊 · 未来来信</h2>
        <p class="reply-text">{{ replyText }}</p>
      </article>
    </div>

    <div class="reply-actions">
      <el-button type="primary" plain icon="el-icon-camera" :loading="savingImage" @click="saveImage">保存图片</el-button>
      <el-button type="primary" plain icon="el-icon-document-copy" @click="handleCopy">复制回信</el-button>
      <el-button v-if="!isPublic" type="primary" plain icon="el-icon-share" @click="$emit('share')">分享到故事墙</el-button>
      <el-button type="success" icon="el-icon-edit" @click="$emit('reset')">再写一封</el-button>
    </div>
    <p class="visibility" role="status">{{ isPublic ? '已公开到故事墙，可在信箱设为私密' : '仅自己可见' }}</p>
    <router-link v-if="letterId" class="inbox-link" :to="{ name: 'Inbox', query: { letter: String(letterId) } }">
      在我的信箱中查看 <AppIcon name="el-icon-right" />
    </router-link>
  </div>
</template>

<script>
import { copyToClipboard } from '@/utils/helpers'

export default {
  name: 'LetterReply',
  props: {
    original: String,
    isPublic: Boolean,
    replyText: { type: String, default: '' },
    letterId: { type: Number, default: null }
  },
  data() {
    return { savingImage: false, compare: false }
  },
  methods: {
    async saveImage() {
      if (this.savingImage) return
      this.savingImage = true
      try {
        const { default: renderCanvas } = await import('html2canvas')
        const paper = this.$refs.paper
        const canvas = await renderCanvas(paper, {
          backgroundColor: '#fbf4e8',
          scale: 2,
          logging: false,
          onclone: document => {
            document.querySelector('.reply-paper:not(.original)').style.animation = 'none'
          }
        })
        const link = document.createElement('a')
        link.download = '时空回廊回信_' + Date.now() + '.png'
        link.href = canvas.toDataURL('image/png')
        link.click()
      } catch {
        this.$message.error('保存图片失败，请重试')
      } finally {
        this.savingImage = false
      }
    },
    async handleCopy() {
      if (await copyToClipboard(this.replyText)) {
        this.$message.success('回信已复制')
      } else {
        this.$message.error('复制失败，请重试')
      }
    }
  }
}
</script>

<style lang="less" scoped>
.letter-reply { max-width: 660px; margin: 0 auto; }
.compare { display: block; background: transparent; cursor: pointer; font: inherit; border: 0; color: var(--seal); margin: 0 auto 14px; min-height: 44px; }
.letter-reply:has(.paired) { max-width: 1080px; }
.paired { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.reply-paper.original { background: #f3eee6; }
@media (max-width: @screen-sm) { .paired { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .letter-reply .reply-paper { animation: none; } }
.reply-paper {
  background: #fbf4e8;
  color: #362b25;
  border: 1px solid #e5d3be;
  border-radius: 14px;
  padding: clamp(20px, 5vw, 44px);
  box-shadow: @shadow-sm;
  animation: reveal-letter 420ms ease-out both;
}

.letter-reply .reply-paper h2 {
  color: #754936;
  letter-spacing: 0.12em;
  font-size: 14px;
  margin-bottom: 18px;
  padding-bottom: 10px;
  border-bottom: 1px solid #e5d3be;
}

.visibility { text-align: center; margin-top: 14px; font-size: 14px; }
.reply-text {
  font-family: 'Songti SC', SimSun, serif;
  font-size: clamp(16px, 2vw, 19px);
  line-height: 1.95;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

@keyframes reveal-letter {
  from { opacity: 0; transform: translateY(7px); }
  to { opacity: 1; transform: translateY(0); }
}

.reply-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 20px; }
.reply-actions .el-button { margin: 0; min-height: 44px; }
.inbox-link { display: flex; justify-content: center; align-items: center; gap: 6px; min-height: 44px; margin-top: 5px; color: #984a34; }
.dark-mode .inbox-link { color: @accent-light; }

@media (max-width: @screen-xs) {
  .reply-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .reply-actions .el-button { padding-inline: 7px; white-space: normal; }
}
</style>
