<template>
  <div class="container about-page">
    <h1 class="page-title">关于时空回廊</h1>
    <p class="page-subtitle">写一封信给未来，也给今天留个记号。</p>
    <dl v-if="stats" class="counts card">
      <div><dt>公开信件</dt><dd>{{ stats.letterCount }}</dd></div>
      <div><dt>公开胶囊</dt><dd>{{ stats.capsulesCount }}</dd></div>
      <div><dt>墙上留言</dt><dd>{{ stats.wallMessageCount }}</dd></div>
    </dl>
    <section class="card">
      <h2>写完信，谁能看到？</h2>
      <p>信件默认私密。选择立即回信时，收信人、称呼和正文会发给 AI 服务，生成一封想象中的回信。服务不可用时，原信保留在当前标签页供重试。</p>
      <p>私密即时回信可以手选一段旧信或日记。选中的文字仅随本次请求发给 AI，回信可能提及这些细节，分享前请先核对。</p>
      <p>公开到故事墙后，访客可以阅读原信和回信。你可以随时在信箱里改回私密。</p>
      <router-link to="/inbox">打开我的信箱 →</router-link>
    </section>
    <section class="card">
      <h2>想留到某一天再读？</h2>
      <p>写信时选“定时投递”，到期后回到站内信箱拆信。只保存原信，不生成回信，也不会向收件人发送电子邮件。</p>
      <router-link to="/write">去写信 →</router-link>
    </section>
    <section class="card">
      <h2>意见与反馈</h2>
      <p>GitHub 上的反馈是公开的。请只描述遇到的问题，避免附上联系方式、私人信件或日记截图。</p>
      <a href="https://github.com/kwinkle505/TimeCorridor/issues" target="_blank" rel="noopener noreferrer">前往 GitHub 公开反馈 ↗</a>
    </section>
  </div>
</template>

<script>
import { statsApi } from '@/api'

export default {
  name: 'About',
  data() { return { stats: null } },
  async mounted() {
    try {
      this.stats = await statsApi.getPublicStats()
    } catch {
      this.stats = null
    }
  }
}
</script>

<style lang="less" scoped>
.about-page { max-width: 760px; padding-block: 40px 64px; }
.counts { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; font-size: 14px; }
dd { font: bold 28px/1.6 Georgia, serif; }
.card { margin-bottom: 16px; padding: clamp(16px, 4vw, 30px); }
h2 { font-size: 20px; }
section p { margin: 10px 0; line-height: 1.85; }
a { display: inline-flex; align-items: center; min-height: 44px; color: var(--tc-teal); font-weight: 600; }
.about-page .counts { background: var(--tc-teal); color: var(--tc-on-teal); }
a:hover { text-decoration: underline; text-underline-offset: 4px; }
</style>
